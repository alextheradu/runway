import "server-only";
import { and, eq, gte, lt, notInArray, sql } from "drizzle-orm";
import { db, syncLocks, trackers, transactions } from "./db";
import { fetchOrganization, fetchTransactionPage, HcbError, perPage, tagLabels, type HcbTransaction } from "./hcb";
import { linkPayments } from "./payments";
import { ShipsError } from "./ships";
import { syncShips } from "./shipsSync";


const maxPages = 80;
const concurrency = 4;
const staleLockMs = 5 * 60_000;
export const staleAfterMs = 10 * 60_000;

export type SyncResult = { ok: true; added: number; projects: number; payments: number } | { ok: false; error: string };

export async function syncTracker(trackerId: string): Promise<SyncResult> {
  await db.delete(syncLocks).where(
    and(eq(syncLocks.trackerId, trackerId), lt(syncLocks.startedAt, new Date(Date.now() - staleLockMs))),
  );
  const locked = await db.insert(syncLocks).values({ trackerId }).onConflictDoNothing().returning();
  if (!locked.length) return { ok: false, error: "A sync is already running." };

  try {
    const [tracker] = await db.select().from(trackers).where(eq(trackers.id, trackerId)).limit(1);
    if (!tracker) return { ok: false, error: "Tracker not found." };

    const organization = await fetchOrganization(tracker.hcbSlug);
    const known = await db
      .select({ id: transactions.id, pending: transactions.pending })
      .from(transactions)
      .where(eq(transactions.trackerId, trackerId));
    const settledIds = new Set(known.filter((row) => !row.pending).map((row) => row.id));
    const firstSync = known.length === 0;

    const fetched: HcbTransaction[] = [];
    const first = await fetchTransactionPage(tracker.hcbSlug, 1);
    fetched.push(...first.items);
    const totalPages = first.totalPages ?? (first.items.length < perPage ? 1 : maxPages);
    let truncated = totalPages > maxPages;
    let reachedKnown = !firstSync && pageIsKnown(first.items, settledIds);

    for (let page = 2; page <= Math.min(totalPages, maxPages) && !reachedKnown; page += concurrency) {
      const batch = Array.from({ length: concurrency }, (_, offset) => page + offset).filter(
        (number) => number <= Math.min(totalPages, maxPages),
      );
      const results = await Promise.all(batch.map((number) => fetchTransactionPage(tracker.hcbSlug, number)));
      for (const result of results) {
        fetched.push(...result.items);
        if (!firstSync && pageIsKnown(result.items, settledIds)) reachedKnown = true;
      }
    }
    if (reachedKnown) truncated = tracker.syncTruncated;

    const rows = dedupe(fetched).map((txn) => ({
      trackerId,
      id: txn.id,
      amountCents: txn.amount_cents,
      memo: txn.memo ?? "",
      date: txn.date,
      type: txn.type,
      pending: txn.pending,
      userName: txn.user?.full_name ?? null,
      tags: tagLabels(txn.tags ?? []),
      syncedAt: new Date(),
    }));
    const before = known.length;

    await db.transaction(async (tx) => {
      for (let index = 0; index < rows.length; index += 500) {
        await tx
          .insert(transactions)
          .values(rows.slice(index, index + 500))
          .onConflictDoUpdate({
            target: [transactions.trackerId, transactions.id],
            set: {
              amountCents: sql`excluded.amount_cents`,
              memo: sql`excluded.memo`,
              date: sql`excluded.date`,
              type: sql`excluded.type`,
              pending: sql`excluded.pending`,
              userName: sql`excluded.user_name`,
              tags: sql`excluded.tags`,
              syncedAt: sql`excluded.synced_at`,
            },
          });
      }

      const oldest = rows.reduce<string | null>((min, row) => (!min || row.date < min ? row.date : min), null);
      if (oldest) {
        await tx
          .delete(transactions)
          .where(
            and(
              eq(transactions.trackerId, trackerId),
              eq(transactions.pending, true),
              gte(transactions.date, oldest),
              rows.length ? notInArray(transactions.id, rows.map((row) => row.id)) : undefined,
            ),
          );
      }

      await tx
        .update(trackers)
        .set({
          hcbOrgId: organization.id,
          hcbName: organization.name,
          hcbLogo: organization.logo,
          balanceCents: organization.balances.balance_cents,
          incomingCents: organization.balances.incoming_balance_cents,
          lastSyncedAt: new Date(),
          syncError: null,
          syncTruncated: truncated,
        })
        .where(eq(trackers.id, trackerId));
    });

    const [{ count }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(transactions)
      .where(eq(transactions.trackerId, trackerId));
    const added = Math.max(0, count - before);

    // A repeating commitment's charge counts as paid as soon as its payment shows up here.
    const payments = await linkPayments(trackerId).catch((error) => {
      console.error("[sync] payments", error);
      return 0;
    });

    let imported = 0;
    try {
      imported = (await syncShips(tracker)).added;
    } catch (error) {
      if (!(error instanceof ShipsError)) console.error("[sync] ships", error);
      const message = `HCB is synced, but ${error instanceof ShipsError ? error.message : "Ships import failed."}`;
      await db.update(trackers).set({ syncError: message }).where(eq(trackers.id, trackerId));
      return { ok: false, error: message };
    }
    return { ok: true, added, projects: imported, payments };
  } catch (error) {
    const message = error instanceof HcbError ? error.message : "Couldn't reach HCB. Try again in a minute.";
    if (!(error instanceof HcbError)) console.error("[sync]", error);
    await db.update(trackers).set({ syncError: message }).where(eq(trackers.id, trackerId));
    return { ok: false, error: message };
  } finally {
    await db.delete(syncLocks).where(eq(syncLocks.trackerId, trackerId));
  }
}

function pageIsKnown(items: HcbTransaction[], settledIds: Set<string>) {
  return items.length > 0 && items.every((txn) => !txn.pending && settledIds.has(txn.id));
}

function dedupe(items: HcbTransaction[]) {
  const seen = new Map<string, HcbTransaction>();
  for (const item of items) seen.set(item.id, item);
  return [...seen.values()];
}

export const isStale = (lastSyncedAt: Date | null) =>
  !lastSyncedAt || Date.now() - lastSyncedAt.getTime() > staleAfterMs;
