import "server-only";
import { db, users } from "../db";
import { createSession } from "./session";

export async function signIn(
  profile: { hcaId: string; email: string; name: string | null; slackId: string | null },
  userAgent: string | null,
) {
  const values = { ...profile, email: profile.email.toLowerCase(), lastLoginAt: new Date() };
  const [user] = await db
    .insert(users)
    .values(values)
    .onConflictDoUpdate({ target: users.hcaId, set: values })
    .returning();
  await createSession(user.id, userAgent);
  return user;
}
