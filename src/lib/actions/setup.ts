"use server";

import { cookies } from "next/headers";
import { setupCookie } from "../setup";
import { requireTrackerAccess } from "../trackers";

/** Hide the setup checklist on this tracker. Setting the cookie re-renders the page without it. */
export async function hideSetup(trackerId: string) {
  const { tracker } = await requireTrackerAccess(trackerId);
  const store = await cookies();
  store.set(setupCookie(tracker.id), "1", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
}
