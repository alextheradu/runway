import "server-only";
import { and, asc, desc, eq, inArray, isNotNull, type SQL } from "drizzle-orm";
import { notFound } from "next/navigation";
import { cache } from "react";
import { isAdmin, requireUser } from "./auth/session";
import {
  categories,
  commitments,
  db,
  rules,
  trackerMembers,
  trackers,
  transactions,
  type MemberRole,
  type Tracker,
  type User,
} from "./db";

export type TrackerAccess = { tracker: Tracker; role: MemberRole; user: User; admin: boolean };

export async function listTrackersFor(user: User) {
  const email = user.email.toLowerCase();
  const rows = await db
    .select({ tracker: trackers, role: trackerMembers.role })
    .from(trackers)
    .leftJoin(trackerMembers, and(eq(trackerMembers.trackerId, trackers.id), eq(trackerMembers.email, email)))
    .where(isAdmin(user) ? undefined : isNotNull(trackerMembers.email))
    .orderBy(asc(trackers.name));
  return rows.map((row) => ({ tracker: row.tracker, role: row.role ?? ("owner" as const), admin: !row.role }));
}

async function findAccess(condition: SQL, user: User): Promise<TrackerAccess | null> {
  const [row] = await db
    .select({ tracker: trackers, role: trackerMembers.role })
    .from(trackers)
    .leftJoin(
      trackerMembers,
      and(eq(trackerMembers.trackerId, trackers.id), eq(trackerMembers.email, user.email.toLowerCase())),
    )
    .where(condition)
    .limit(1);
  if (!row) return null;
  if (isAdmin(user)) return { tracker: row.tracker, role: "owner", user, admin: !row.role };
  return row.role ? { tracker: row.tracker, role: row.role, user, admin: false } : null;
}

export const getTrackerOr404 = cache(async (slug: string) => {
  const user = await requireUser(`/t/${slug}`);
  const access = await findAccess(eq(trackers.slug, slug), user);
  if (!access) notFound();
  return access;
});

export async function requireTrackerAccess(trackerId: string, options: { owner?: boolean } = {}) {
  const user = await requireUser();
  const access = await findAccess(eq(trackers.id, trackerId), user);
  if (!access) throw new Error("You don't have access to this tracker.");
  if (options.owner && access.role !== "owner") throw new Error("Only owners can do that.");
  return access;
}

export const loadBudgetData = cache(async (trackerId: string) => {
  const [categoryList, ruleList, commitmentList, transactionList] = await Promise.all([
    db
      .select()
      .from(categories)
      .where(eq(categories.trackerId, trackerId))
      .orderBy(asc(categories.sortOrder), asc(categories.name)),
    db.select().from(rules).where(eq(rules.trackerId, trackerId)).orderBy(asc(rules.createdAt)),
    db
      .select()
      .from(commitments)
      .where(eq(commitments.trackerId, trackerId))
      .orderBy(desc(commitments.createdAt)),
    db
      .select()
      .from(transactions)
      .where(eq(transactions.trackerId, trackerId))
      .orderBy(desc(transactions.date), desc(transactions.id)),
  ]);
  return { categoryList, ruleList, commitmentList, transactionList };
});

export async function listMembers(trackerId: string) {
  return db
    .select()
    .from(trackerMembers)
    .where(eq(trackerMembers.trackerId, trackerId))
    .orderBy(asc(trackerMembers.addedAt));
}

export async function categoryBelongs(trackerId: string, categoryId: string | null) {
  if (!categoryId) return true;
  const [row] = await db
    .select({ id: categories.id })
    .from(categories)
    .where(and(eq(categories.id, categoryId), eq(categories.trackerId, trackerId)))
    .limit(1);
  return !!row;
}

export async function slugAvailable(slugs: string[]) {
  const taken = await db.select({ slug: trackers.slug }).from(trackers).where(inArray(trackers.slug, slugs));
  const takenSet = new Set(taken.map((row) => row.slug));
  return slugs.find((slug) => !takenSet.has(slug)) ?? null;
}

export const todayIso = () => new Date().toISOString().slice(0, 10);
