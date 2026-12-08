"use server";

import { and, eq, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { canRemove, normalizeEmail, roleProblem } from "../access";
import { requireStaff, requireUser, isStaff } from "../auth/session";
import { categories, db, trackerMembers, trackers, transactions } from "../db";
import { accessPolicy } from "../env";
import { fetchOrganization, HcbError } from "../hcb";
import { parseHcbSlug } from "../hcbLink";
import { parseUnitValue } from "../money";
import { fetchShipsPrograms, sameProgram } from "../ships";
import { clearShipsProjects, syncShips } from "../shipsSync";
import { syncTracker } from "../sync";
import { requireTrackerAccess, slugAvailable } from "../trackers";
import { done, failed, isoDate, money, optionalText, slugify, text, wholeNumber, type ActionState } from "./form";

const starterCategories = [
  { name: "Shop fulfillment", color: "blue" },
  { name: "Grants", color: "orange" },
  { name: "Shipping", color: "cyan" },
  { name: "Prizes & swag", color: "purple" },
  { name: "Operations", color: "slate" },
];

export type HcbPreview =
  | { ok: true; slug: string; name: string; logo: string | null; balanceCents: number }
  | { ok: false; error: string };

export async function previewHcb(link: string): Promise<HcbPreview> {
  await requireStaff();
  const slug = parseHcbSlug(link);
  if (!slug) return { ok: false, error: "That doesn't look like an HCB link. Try hcb.hackclub.com/your-org." };
  try {
    const organization = await fetchOrganization(slug);
    return {
      ok: true,
      slug: organization.slug,
      name: organization.name,
      logo: organization.logo,
      balanceCents: organization.balances.balance_cents,
    };
  } catch (error) {
    return { ok: false, error: error instanceof HcbError ? error.message : "Couldn't reach HCB." };
  }
}

export async function createTracker(_: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  if (!isStaff(user)) return failed("Only Hack Club staff can create trackers. Ask your Hack Club contact to add you to one.");
  const name = text(formData, "name", 80);
  if (!name) return failed("Give the tracker a name.");
  const hcbSlug = parseHcbSlug(text(formData, "hcbLink", 300));
  if (!hcbSlug) return failed("That doesn't look like an HCB link. Try hcb.hackclub.com/your-org.");

  let organization;
  try {
    organization = await fetchOrganization(hcbSlug);
  } catch (error) {
    return failed(error instanceof HcbError ? error.message : "Couldn't reach HCB.");
  }

  const base = slugify(name);
  const slug = await slugAvailable([base, ...Array.from({ length: 8 }, (_, index) => `${base}-${index + 2}`)]);
  if (!slug) return failed("Lots of trackers already use that name. Try another.");

  const [tracker] = await db
    .insert(trackers)
    .values({
      slug,
      name,
      hcbSlug: organization.slug,
      hcbOrgId: organization.id,
      hcbName: organization.name,
      hcbLogo: organization.logo,
      balanceCents: organization.balances.balance_cents,
      incomingCents: organization.balances.incoming_balance_cents,
      startsOn: isoDate(formData, "startsOn"),
      endsOn: isoDate(formData, "endsOn"),
      createdById: user.id,
    })
    .returning();
  await db.insert(trackerMembers).values({ trackerId: tracker.id, email: user.email.toLowerCase(), role: "owner" });
  await db
    .insert(categories)
    .values(starterCategories.map((category, index) => ({ ...category, trackerId: tracker.id, sortOrder: index })));

  await syncTracker(tracker.id);
  redirect(`/t/${slug}`);
}

export async function syncNow(trackerId: string): Promise<ActionState> {
  const { tracker } = await requireTrackerAccess(trackerId);
  const result = await syncTracker(trackerId);
  revalidatePath(`/t/${tracker.slug}`, "layout");
  if (!result.ok) return failed(result.error);
  const news = [
    result.added && `+${result.added} new`,
    result.projects && `+${result.projects} ships`,
    result.payments && `${result.payments} charge${result.payments === 1 ? "" : "s"} marked paid`,
  ].filter(Boolean);
  return done(news.length ? news.join(" · ") : "Up to date");
}

export async function updateGeneral(_: ActionState, formData: FormData): Promise<ActionState> {
  const { tracker } = await requireTrackerAccess(text(formData, "trackerId"));
  const name = text(formData, "name", 80);
  if (!name) return failed("Give the tracker a name.");
  const reserveCents = money(formData, "reserve", { allowEmpty: true });
  if (reserveCents === null) return failed("The reserve needs to be a dollar amount, like 250.");
  const startsOn = isoDate(formData, "startsOn");
  const endsOn = isoDate(formData, "endsOn");
  if (startsOn && endsOn && endsOn < startsOn) return failed("The end date is before the start date.");

  const hcbSlug = parseHcbSlug(text(formData, "hcbLink", 300));
  if (!hcbSlug) return failed("That doesn't look like an HCB link.");
  const hcbChanged = hcbSlug !== tracker.hcbSlug;
  if (hcbChanged) {
    try {
      await fetchOrganization(hcbSlug);
    } catch (error) {
      return failed(error instanceof HcbError ? error.message : "Couldn't reach HCB.");
    }
  }

  await db
    .update(trackers)
    .set({
      name,
      reserveCents,
      startsOn,
      endsOn,
      countPlanned: formData.get("countPlanned") === "on",
      ...(hcbChanged ? { hcbSlug, lastSyncedAt: null, syncTruncated: false } : {}),
    })
    .where(eq(trackers.id, tracker.id));

  if (hcbChanged) {
    await db.delete(transactions).where(eq(transactions.trackerId, tracker.id));
    await syncTracker(tracker.id);
  }
  revalidatePath(`/t/${tracker.slug}`, "layout");
  return done("Saved.");
}

export async function updateCurrency(_: ActionState, formData: FormData): Promise<ActionState> {
  const { tracker } = await requireTrackerAccess(text(formData, "trackerId"));
  const currencyName = optionalText(formData, "currencyName", 30);
  const unitValueMicros = currencyName ? parseUnitValue(text(formData, "unitValue")) : 0;
  if (unitValueMicros === null) return failed("Value per unit needs to be a dollar amount, like 0.01.");
  const outstandingUnits = currencyName ? wholeNumber(formData, "outstandingUnits") : 0;
  if (outstandingUnits === null) return failed("Units in circulation needs to be a whole number.");

  const changedCount = outstandingUnits !== tracker.outstandingUnits;
  await db
    .update(trackers)
    .set({
      currencyName,
      unitValueMicros,
      outstandingUnits,
      ...(changedCount ? { outstandingUpdatedAt: new Date() } : {}),
    })
    .where(eq(trackers.id, tracker.id));
  revalidatePath(`/t/${tracker.slug}`, "layout");
  return done("Saved.");
}

export async function addMember(_: ActionState, formData: FormData): Promise<ActionState> {
  const { tracker, user } = await requireTrackerAccess(text(formData, "trackerId"));
  if (!isStaff(user)) return failed("Only Hack Club staff can add people.");
  const email = normalizeEmail(text(formData, "email", 254));
  const role = formData.get("role") === "owner" ? "owner" : "editor";
  const problem = roleProblem(email, role, accessPolicy());
  if (problem) return failed(problem);
  if (role === "editor" && !(await hasOtherOwner(tracker.id, email))) return failed("A tracker needs at least one owner.");
  await db
    .insert(trackerMembers)
    .values({ trackerId: tracker.id, email, role })
    .onConflictDoUpdate({ target: [trackerMembers.trackerId, trackerMembers.email], set: { role } });
  revalidatePath(`/t/${tracker.slug}/settings`);
  return done(`Added ${email}`);
}

export async function removeMember(trackerId: string, email: string): Promise<ActionState> {
  const { tracker, user } = await requireTrackerAccess(trackerId);
  const target = normalizeEmail(email);
  if (!canRemove(user.email, target, accessPolicy())) return failed("Only Hack Club staff can remove people.");
  if (!(await hasOtherOwner(trackerId, target))) return failed("A tracker needs at least one owner.");
  await db.delete(trackerMembers).where(and(eq(trackerMembers.trackerId, trackerId), eq(trackerMembers.email, target)));
  if (target === user.email.toLowerCase()) redirect("/trackers");
  revalidatePath(`/t/${tracker.slug}/settings`);
  return done("Removed.");
}

async function hasOtherOwner(trackerId: string, email: string) {
  const owners = await db
    .select({ email: trackerMembers.email })
    .from(trackerMembers)
    .where(and(eq(trackerMembers.trackerId, trackerId), eq(trackerMembers.role, "owner"), ne(trackerMembers.email, email)))
    .limit(1);
  return owners.length > 0;
}

export async function deleteTracker(_: ActionState, formData: FormData): Promise<ActionState> {
  const { tracker } = await requireTrackerAccess(text(formData, "trackerId"), { owner: true });
  if (text(formData, "confirm") !== tracker.name) return failed(`Type “${tracker.name}” to confirm.`);
  await db.delete(trackers).where(eq(trackers.id, tracker.id));
  redirect("/trackers");
}

export async function updateIncome(_: ActionState, formData: FormData): Promise<ActionState> {
  const { tracker } = await requireTrackerAccess(text(formData, "trackerId"));
  const wpsRateCents = money(formData, "rate");
  if (wpsRateCents === null || wpsRateCents <= 0) return failed("Rate must be a dollar amount, like 85.");
  const incomeMemo = text(formData, "incomeMemo", 300);
  const fineMemo = text(formData, "fineMemo", 300);
  if (!incomeMemo || !fineMemo) return failed("Both memo patterns are needed.");

  let shipsYsws = optionalText(formData, "shipsYsws", 100);
  if (shipsYsws) {
    // Match Ships' spelling so the filter and the coverage count line up.
    const programs = await fetchShipsPrograms().catch(() => null);
    const known = programs && Object.keys(programs).find((name) => sameProgram(name, shipsYsws!));
    if (programs && !known) return failed(`Ships has no program called “${shipsYsws}”. Pick one from the list.`);
    if (known) shipsYsws = known;
  }
  const programChanged = !sameProgram(shipsYsws ?? "", tracker.shipsYsws ?? "");

  await db
    .update(trackers)
    .set({ wpsRateCents, incomeMemo, fineMemo, shipsYsws, ...(programChanged ? { shipsSyncedAt: null } : {}) })
    .where(eq(trackers.id, tracker.id));

  let message = "Saved.";
  if (programChanged) {
    await clearShipsProjects(tracker.id);
    if (shipsYsws) {
      try {
        const { added } = await syncShips({ id: tracker.id, shipsYsws });
        message = `Saved. Imported ${added} project${added === 1 ? "" : "s"} from Ships.`;
      } catch {
        message = "Saved. Ships didn't answer, so projects will import on the next sync.";
      }
    }
  }
  revalidatePath(`/t/${tracker.slug}`, "layout");
  return done(message);
}
