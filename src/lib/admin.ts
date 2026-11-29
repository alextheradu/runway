import "server-only";
import { asc, count, desc, eq, gt, isNull, sql } from "drizzle-orm";
import { isAdminEmail, isStaffEmail } from "./access";
import { db, sessions, trackerMembers, trackers, users } from "./db";
import { accessPolicy } from "./env";

export type Access = "admin" | "staff" | "member";

export async function loadAdminData() {
  const policy = accessPolicy();
  const now = new Date();

  const [trackerRows, userRows, inviteRows, [{ value: liveSessions }]] = await Promise.all([
    db
      .select({
        tracker: trackers,
        creatorEmail: users.email,
        members: sql<number>`(select count(*)::int from ${trackerMembers} where ${trackerMembers.trackerId} = ${trackers.id})`,
      })
      .from(trackers)
      .leftJoin(users, eq(users.id, trackers.createdById))
      .orderBy(asc(trackers.name)),
    db
      .select({
        user: users,
        // Explicit aliases: Drizzle drops table prefixes in single-table selects, so `${users.id}` would bind to the subquery's table.
        sessions: sql<number>`(select count(*)::int from sessions s where s.user_id = users.id and s.expires_at > now())`,
        trackers: sql<number>`(select count(*)::int from tracker_members m where m.email = lower(users.email))`,
      })
      .from(users)
      .orderBy(desc(users.lastLoginAt)),
    db
      .select({
        email: trackerMembers.email,
        trackers: sql<string[]>`array_agg(${trackers.name} order by ${trackers.name})`,
        firstAdded: sql<Date>`min(${trackerMembers.addedAt})`,
      })
      .from(trackerMembers)
      .innerJoin(trackers, eq(trackers.id, trackerMembers.trackerId))
      .leftJoin(users, eq(sql`lower(${users.email})`, trackerMembers.email))
      .where(isNull(users.id))
      .groupBy(trackerMembers.email)
      .orderBy(asc(trackerMembers.email)),
    db.select({ value: count() }).from(sessions).where(gt(sessions.expiresAt, now)),
  ]);

  const accessOf = (email: string): Access =>
    isAdminEmail(email, policy) ? "admin" : isStaffEmail(email, policy) ? "staff" : "member";

  return {
    policy,
    trackers: trackerRows.map((row) => ({ ...row.tracker, creatorEmail: row.creatorEmail, members: row.members })),
    users: userRows.map((row) => ({ ...row.user, sessions: row.sessions, trackers: row.trackers, access: accessOf(row.user.email) })),
    invites: inviteRows.map((row) => ({ ...row, firstAdded: new Date(row.firstAdded) })),
    liveSessions,
    now: now.getTime(),
  };
}
