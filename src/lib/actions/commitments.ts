"use server";

import { and, eq, isNotNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { commitmentKind, commitmentRepeat, commitments, commitmentStatus, db, transactions, type CommitmentStatus } from "../db";
import { categoryBelongs, requireTrackerAccess } from "../trackers";
import { done, failed, isoDate, money, oneOf, optionalText, text, wholeNumber, type ActionState } from "./form";

const kinds = commitmentKind.enumValues;
const statuses = commitmentStatus.enumValues;
const repeatOptions = ["", ...commitmentRepeat.enumValues] as const;

function readCommitment(formData: FormData) {
  const title = text(formData, "title", 140);
  if (!title) return { error: "What's it for? Add a short title." } as const;
  const quantity = wholeNumber(formData, "quantity", { min: 1, max: 100_000 });
  if (quantity === null) return { error: "Quantity needs to be a whole number, 1 or more." } as const;
  const unitCents = money(formData, "unitCost");
  if (unitCents === null || unitCents === 0) return { error: "Cost needs to be a dollar amount above zero." } as const;

  const repeats = oneOf(formData, "repeats", repeatOptions, "") || null;
  const dueOn = isoDate(formData, "dueOn");
  const endsOn = repeats ? isoDate(formData, "endsOn") : null;
  if (repeats && dueOn && endsOn && endsOn < dueOn) return { error: "The end date is before the first charge." } as const;

  let refundCents: number | null = null;
  if (!repeats && formData.get("refundable") === "on") {
    const entered = money(formData, "refundAmount", { allowEmpty: true });
    if (entered === null) return { error: "Refund needs to be a dollar amount." } as const;
    refundCents = entered || quantity * unitCents;
    if (refundCents > quantity * unitCents) return { error: "The refund can't be more than the item costs." } as const;
  }

  return {
    values: {
      title,
      quantity,
      unitCents,
      kind: oneOf(formData, "kind", kinds, "other"),
      status: oneOf(formData, "status", ["planned", "committed"] as const, "committed"),
      categoryId: text(formData, "categoryId") || null,
      dueOn,
      repeats,
      endsOn,
      refundCents,
      notes: optionalText(formData, "notes"),
    },
  } as const;
}

export async function saveCommitment(_: ActionState, formData: FormData): Promise<ActionState> {
  const { tracker, user } = await requireTrackerAccess(text(formData, "trackerId"));
  const parsed = readCommitment(formData);
  if ("error" in parsed) return failed(parsed.error!);
  if (!(await categoryBelongs(tracker.id, parsed.values.categoryId))) return failed("Pick a budget line from the list.");

  const id = text(formData, "id");
  if (id) {
    const { status, ...rest } = parsed.values;
    const [existing] = await db
      .select({ status: commitments.status })
      .from(commitments)
      .where(and(eq(commitments.id, id), eq(commitments.trackerId, tracker.id)));
    if (!existing) return failed("That item is gone. Refresh the page.");
    let nextStatus = existing.status === "paid" || existing.status === "cancelled" ? existing.status : status;
    // A repeating item has no single "paid" moment, so one that turns repeating goes back to open.
    if (rest.repeats && nextStatus === "paid") nextStatus = "committed";
    const refundCleared = rest.refundCents === null ? { refundedAt: null, refundTransactionId: null } : {};
    await db
      .update(commitments)
      .set({ ...rest, ...refundCleared, status: nextStatus, ...(nextStatus !== existing.status ? { closedAt: null, hcbTransactionId: null } : {}) })
      .where(and(eq(commitments.id, id), eq(commitments.trackerId, tracker.id)));
  } else {
    await db.insert(commitments).values({ ...parsed.values, trackerId: tracker.id, createdByEmail: user.email });
  }
  revalidatePath(`/t/${tracker.slug}`, "layout");
  return done(id ? "Saved." : "Added.");
}

export async function setCommitmentStatus(
  trackerId: string,
  commitmentId: string,
  status: CommitmentStatus,
  hcbTransactionId?: string,
): Promise<ActionState> {
  const { tracker } = await requireTrackerAccess(trackerId);
  if (!statuses.includes(status)) return failed("Unknown status.");
  if (status === "paid") {
    const [row] = await db
      .select({ repeats: commitments.repeats })
      .from(commitments)
      .where(and(eq(commitments.id, commitmentId), eq(commitments.trackerId, tracker.id)));
    if (row?.repeats) return failed("Repeating items get charged on their own. Stop it instead when it ends.");
  }
  if (hcbTransactionId) {
    const [txn] = await db
      .select({ id: transactions.id })
      .from(transactions)
      .where(and(eq(transactions.trackerId, tracker.id), eq(transactions.id, hcbTransactionId)));
    if (!txn) return failed("That HCB transaction isn't in this tracker.");
  }
  const closed = status === "paid" || status === "cancelled";
  await db
    .update(commitments)
    .set({
      status,
      closedAt: closed ? new Date() : null,
      hcbTransactionId: status === "paid" ? (hcbTransactionId ?? null) : null,
    })
    .where(and(eq(commitments.id, commitmentId), eq(commitments.trackerId, tracker.id)));
  revalidatePath(`/t/${tracker.slug}`, "layout");
  return done();
}

export async function setRefunded(
  trackerId: string,
  commitmentId: string,
  refunded: boolean,
  hcbTransactionId?: string,
): Promise<ActionState> {
  const { tracker } = await requireTrackerAccess(trackerId);
  if (refunded && hcbTransactionId) {
    const [txn] = await db
      .select({ id: transactions.id })
      .from(transactions)
      .where(and(eq(transactions.trackerId, tracker.id), eq(transactions.id, hcbTransactionId)));
    if (!txn) return failed("That HCB transaction isn't in this tracker.");
  }
  const [row] = await db
    .update(commitments)
    .set({ refundedAt: refunded ? new Date() : null, refundTransactionId: refunded ? (hcbTransactionId ?? null) : null })
    .where(and(eq(commitments.id, commitmentId), eq(commitments.trackerId, tracker.id), isNotNull(commitments.refundCents)))
    .returning({ id: commitments.id });
  if (!row) return failed("That item isn't marked as getting a refund.");
  revalidatePath(`/t/${tracker.slug}`, "layout");
  return done();
}

export async function deleteCommitment(trackerId: string, commitmentId: string): Promise<ActionState> {
  const { tracker } = await requireTrackerAccess(trackerId);
  await db.delete(commitments).where(and(eq(commitments.id, commitmentId), eq(commitments.trackerId, tracker.id)));
  revalidatePath(`/t/${tracker.slug}`, "layout");
  return done("Deleted.");
}
