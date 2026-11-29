"use server";

import { and, eq, max, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { categories, commitments, db, ruleField, rules, transactions } from "../db";
import { categorize } from "../budget";
import { categoryBelongs, loadBudgetData, requireTrackerAccess } from "../trackers";
import { categoryColors } from "../colors";
import { done, failed, money, oneOf, text, type ActionState } from "./form";

export async function saveCategory(_: ActionState, formData: FormData): Promise<ActionState> {
  const { tracker } = await requireTrackerAccess(text(formData, "trackerId"));
  const name = text(formData, "name", 60);
  if (!name) return failed("Name the budget line.");
  const allocatedCents = money(formData, "allocated", { allowEmpty: true });
  if (allocatedCents === null) return failed("Budget needs to be a dollar amount, like 500.");
  const color = oneOf(formData, "color", categoryColors, "slate");

  const id = text(formData, "id");
  if (id) {
    await db
      .update(categories)
      .set({ name, allocatedCents, color })
      .where(and(eq(categories.id, id), eq(categories.trackerId, tracker.id)));
  } else {
    const [{ last }] = await db
      .select({ last: max(categories.sortOrder) })
      .from(categories)
      .where(eq(categories.trackerId, tracker.id));
    await db.insert(categories).values({ trackerId: tracker.id, name, allocatedCents, color, sortOrder: (last ?? -1) + 1 });
  }
  revalidatePath(`/t/${tracker.slug}`, "layout");
  return done(id ? "Saved." : "Added.");
}

export async function deleteCategory(trackerId: string, categoryId: string): Promise<ActionState> {
  const { tracker } = await requireTrackerAccess(trackerId);
  await db.delete(categories).where(and(eq(categories.id, categoryId), eq(categories.trackerId, tracker.id)));
  revalidatePath(`/t/${tracker.slug}`, "layout");
  return done("Deleted. Its transactions and items are uncategorized now.");
}

export async function addRule(_: ActionState, formData: FormData): Promise<ActionState> {
  const { tracker } = await requireTrackerAccess(text(formData, "trackerId"));
  const pattern = text(formData, "pattern", 120);
  if (!pattern) return failed("Type what the memo should contain.");
  const categoryId = text(formData, "categoryId");
  if (!categoryId || !(await categoryBelongs(tracker.id, categoryId))) return failed("Pick a budget line.");
  const field = oneOf(formData, "field", ruleField.enumValues, "memo");
  await db.insert(rules).values({ trackerId: tracker.id, categoryId, field, pattern });
  revalidatePath(`/t/${tracker.slug}`, "layout");
  return done("Rule added.");
}

/** Make a memo rule from the ledger, and say how many purchases it sorts now that it exists. */
export async function addRuleFromLedger(trackerId: string, categoryId: string, rawPattern: string): Promise<ActionState> {
  const { tracker } = await requireTrackerAccess(trackerId);
  const pattern = rawPattern.trim().slice(0, 120);
  if (!pattern) return failed("Type what the memo should contain.");
  if (!categoryId || !(await categoryBelongs(tracker.id, categoryId))) return failed("Pick a budget line.");
  const [rule] = await db.insert(rules).values({ trackerId: tracker.id, categoryId, field: "memo", pattern }).returning({ id: rules.id });
  revalidatePath(`/t/${tracker.slug}`, "layout");

  const { ruleList, transactionList } = await loadBudgetData(tracker.id);
  // Rules are tried oldest first, so an earlier rule can still win for some of these.
  const sorted = transactionList.filter(
    (txn) => txn.amountCents < 0 && !txn.categoryId && categorize(txn, ruleList) === categoryId && categorize(txn, ruleList.filter((item) => item.id !== rule.id)) !== categoryId,
  ).length;
  return done(sorted ? `Rule added · sorted ${sorted} more` : "Rule added");
}

export async function deleteRule(trackerId: string, ruleId: string): Promise<ActionState> {
  const { tracker } = await requireTrackerAccess(trackerId);
  await db.delete(rules).where(and(eq(rules.id, ruleId), eq(rules.trackerId, tracker.id)));
  revalidatePath(`/t/${tracker.slug}`, "layout");
  return done("Rule removed.");
}

export async function setTransactionCategory(
  trackerId: string,
  transactionId: string,
  categoryId: string | null,
): Promise<ActionState> {
  const { tracker } = await requireTrackerAccess(trackerId);
  if (!(await categoryBelongs(tracker.id, categoryId))) return failed("Pick a budget line from the list.");
  await db
    .update(transactions)
    .set({ categoryId })
    .where(and(eq(transactions.trackerId, tracker.id), eq(transactions.id, transactionId)));
  revalidatePath(`/t/${tracker.slug}`, "layout");
  return done();
}

async function findTransaction(trackerId: string, transactionId: string) {
  const [row] = await db
    .select()
    .from(transactions)
    .where(and(eq(transactions.trackerId, trackerId), eq(transactions.id, transactionId)))
    .limit(1);
  return row ?? null;
}

/** Mark a purchase as getting money back (`cents`), or clear it with `null`. */
export async function expectRefund(trackerId: string, transactionId: string, cents: number | null): Promise<ActionState> {
  const { tracker } = await requireTrackerAccess(trackerId);
  const purchase = await findTransaction(tracker.id, transactionId);
  if (!purchase || purchase.amountCents >= 0) return failed("Only money going out can be refunded.");
  if (cents !== null && (!Number.isSafeInteger(cents) || cents <= 0)) return failed("Refund needs to be a dollar amount above zero.");
  if (cents !== null && cents > -purchase.amountCents) return failed("The refund can't be more than the purchase.");
  await db
    .update(transactions)
    .set(cents === null ? { refundCents: null, refundTransactionId: null } : { refundCents: cents })
    .where(and(eq(transactions.trackerId, tracker.id), eq(transactions.id, transactionId)));
  revalidatePath(`/t/${tracker.slug}`, "layout");
  return done();
}

/** Fold the deposit that refunded a purchase into it, so the pair nets out. `null` splits them again. */
export async function mergeRefund(trackerId: string, transactionId: string, refundId: string | null): Promise<ActionState> {
  const { tracker } = await requireTrackerAccess(trackerId);
  const purchase = await findTransaction(tracker.id, transactionId);
  if (!purchase || purchase.amountCents >= 0) return failed("Only money going out can be refunded.");
  if (refundId) {
    const deposit = await findTransaction(tracker.id, refundId);
    if (!deposit || deposit.amountCents <= 0) return failed("Pick money that came in.");
    const [elsewhere] = await db
      .select({ id: transactions.id })
      .from(transactions)
      .where(
        and(eq(transactions.trackerId, tracker.id), eq(transactions.refundTransactionId, refundId), ne(transactions.id, transactionId)),
      )
      .limit(1);
    const [onCommitment] = await db
      .select({ id: commitments.id })
      .from(commitments)
      .where(and(eq(commitments.trackerId, tracker.id), eq(commitments.refundTransactionId, refundId)))
      .limit(1);
    if (elsewhere || onCommitment) return failed("That deposit is already the refund for something else.");
  }
  await db
    .update(transactions)
    .set({ refundTransactionId: refundId })
    .where(and(eq(transactions.trackerId, tracker.id), eq(transactions.id, transactionId)));
  revalidatePath(`/t/${tracker.slug}`, "layout");
  return done();
}
