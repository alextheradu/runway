"use server";

import { revalidatePath } from "next/cache";
import { applyEvent } from "../api/events";
import { InputError } from "../api/http";
import { requireTrackerAccess } from "../trackers";
import { done, failed, money, optionalText, text, type ActionState } from "./form";

export async function recordFine(_: ActionState, formData: FormData): Promise<ActionState> {
  const { tracker } = await requireTrackerAccess(text(formData, "trackerId"));
  const cents = money(formData, "amount");
  if (!cents) return failed("Amount must be above zero.");
  const projectId = text(formData, "projectId", 200);
  try {
    await applyEvent(tracker, {
      type: "fined",
      amountCents: cents,
      reason: optionalText(formData, "reason", 1000) ?? undefined,
      ...(projectId ? { project: { id: projectId } } : {}),
    });
  } catch (error) {
    if (error instanceof InputError) return failed(error.message);
    throw error;
  }
  revalidatePath(`/t/${tracker.slug}`, "layout");
  return done("Fine recorded.");
}
