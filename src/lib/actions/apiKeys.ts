"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { createApiKey } from "../api/keys";
import { apiKeys, db } from "../db";
import { requireTrackerAccess } from "../trackers";
import { done, failed, text, type ActionState } from "./form";

export type KeyState = (ActionState & { secret?: string }) | null;

export async function createKey(_: KeyState, formData: FormData): Promise<KeyState> {
  const { tracker, user } = await requireTrackerAccess(text(formData, "trackerId"));
  const name = text(formData, "name", 60);
  if (!name) return failed("Name it after what will use it.");
  const secret = await createApiKey(tracker.id, name, user.email);
  revalidatePath(`/t/${tracker.slug}/api-keys`);
  return { ...done(), secret };
}

export async function deleteKey(trackerId: string, keyId: string): Promise<ActionState> {
  const { tracker } = await requireTrackerAccess(trackerId);
  await db.delete(apiKeys).where(and(eq(apiKeys.id, keyId), eq(apiKeys.trackerId, tracker.id)));
  revalidatePath(`/t/${tracker.slug}/api-keys`);
  return done("Deleted.");
}
