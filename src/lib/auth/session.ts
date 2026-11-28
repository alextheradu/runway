import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { isAdminEmail, isStaffEmail } from "../access";
import { db, sessions, users, type User } from "../db";
import { accessPolicy } from "../env";

export const sessionCookie = "runway_session";
const sessionDays = 30;

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function createSession(userId: string, userAgent: string | null) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + sessionDays * 86_400_000);
  await db.insert(sessions).values({ id: hashToken(token), userId, expiresAt, userAgent });
  (await cookies()).set(sessionCookie, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession() {
  const store = await cookies();
  const token = store.get(sessionCookie)?.value;
  if (token) await db.delete(sessions).where(eq(sessions.id, hashToken(token)));
  store.delete(sessionCookie);
}

export const getCurrentUser = cache(async (): Promise<User | null> => {
  await connection();
  const token = (await cookies()).get(sessionCookie)?.value;
  if (!token) return null;
  const [row] = await db
    .select({ user: users })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(and(eq(sessions.id, hashToken(token)), gt(sessions.expiresAt, new Date())))
    .limit(1);
  return row?.user ?? null;
});

export async function requireUser(next = "/trackers") {
  const user = await getCurrentUser();
  if (!user) redirect(`/auth/login?next=${encodeURIComponent(next)}`);
  return user;
}

export const isStaff = (user: Pick<User, "email">) => isStaffEmail(user.email, accessPolicy());

export const isAdmin = (user: Pick<User, "email">) => isAdminEmail(user.email, accessPolicy());

export async function requireAdmin() {
  const user = await requireUser();
  if (!isAdmin(user)) throw new Error("Only admins can do that.");
  return user;
}

export async function requireStaff() {
  const user = await requireUser();
  if (!isStaff(user)) throw new Error("Only Hack Club staff can do that.");
  return user;
}
