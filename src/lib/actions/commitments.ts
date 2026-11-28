"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { commitmentKind, commitments, commitmentStatus, db, transactions, type CommitmentStatus } from "../db";
import { categoryBelongs, requireTrackerAccess } from "../trackers";
import { done, failed, isoDate, money, oneOf, optionalText, text, wholeNumber, type ActionState } from "./form";

const kinds = commitmentKind.enumValues;
const statuses = commitmentStatus.enumValues;

function readCommitment(formData: FormData) {
  const title = text(formData, "title", 140);
  if (!title) return { error: "What's it for? Add a short title." } as const;
  const quantity = wholeNumber(formData, "quantity", { min: 1, max: 100_000 });
  if (quantity === null) return { error: "Quantity needs to be a whole number, 1 or more." } as const;
  const unitCents = money(formData, "unitCost");
  if (unitCents === null || unitCents === 0) return { error: "Cost needs to be a dollar amount above zero." } as const;
  return {
    values: {
      title,
      quantity,
      unitCents,
      kind: oneOf(formData, "kind", kinds, "other"),
      status: oneOf(formData, "status", ["planned", "committed"] as const, "committed"),
      categoryId: text(formData, "categoryId") || null,
      dueOn: isoDate(formData, "dueOn"),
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
    const nextStatus = existing.status === "paid" || existing.status === "cancelled" ? existing.status : status;
    await db
      .update(commitments)
      .set({ ...rest, status: nextStatus })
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

export async function deleteCommitment(trackerId: string, commitmentId: string): Promise<ActionState> {
  const { tracker } = await requireTrackerAccess(trackerId);
  await db.delete(commitments).where(and(eq(commitments.id, commitmentId), eq(commitments.trackerId, tracker.id)));
  revalidatePath(`/t/${tracker.slug}`, "layout");
  return done("Deleted.");
}
