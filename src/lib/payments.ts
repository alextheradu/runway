import "server-only";
import { and, eq, isNull, lt } from "drizzle-orm";
import { matchPayments } from "./budget";
import { commitments, db, transactions } from "./db";

/**
 * Link new HCB payments to the repeating commitments they pay for, so a charge counts as paid the
 * moment it lands. Only items someone has linked a payment to by hand are matched. Returns how many
 * payments were linked.
 */
export async function linkPayments(trackerId: string) {
  const commitmentList = await db.select().from(commitments).where(eq(commitments.trackerId, trackerId));
  if (!commitmentList.some((item) => item.repeats && item.matchMemo)) return 0;
  const outgoing = await db
    .select()
    .from(transactions)
    .where(and(eq(transactions.trackerId, trackerId), lt(transactions.amountCents, 0)));

  let linked = 0;
  for (const match of matchPayments(commitmentList, outgoing)) {
    const rows = await db
      .update(transactions)
      .set({ commitmentId: match.commitmentId })
      .where(and(eq(transactions.trackerId, trackerId), eq(transactions.id, match.transactionId), isNull(transactions.commitmentId)))
      .returning({ id: transactions.id });
    linked += rows.length;
  }
  return linked;
}
