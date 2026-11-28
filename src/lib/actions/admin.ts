"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "../auth/session";
import { db, sessions } from "../db";
import { done, failed, type ActionState } from "./form";

export async function signOutEverywhere(userId: string): Promise<ActionState> {
  const admin = await requireAdmin();
  if (admin.id === userId) return failed("Use the sign-out button to sign yourself out.");
  await db.delete(sessions).where(eq(sessions.userId, userId));
  revalidatePath("/admin");
  return done("Signed out everywhere.");
}
