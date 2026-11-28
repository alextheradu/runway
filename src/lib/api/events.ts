import "server-only";
import { and, eq } from "drizzle-orm";
import { db, eventType, projectEvents, projects, type EventType, type Project, type Tracker } from "../db";
import { isSlackId } from "../slack";
import { InputError, optionalDate, optionalNumber, optionalString, readCents, readSeconds } from "./http";

export type EventResult = { replayed: boolean; event: typeof projectEvents.$inferSelect; project: Project | null };

export async function applyEvent(tracker: Tracker, body: Record<string, unknown>): Promise<EventResult> {
  const type = body.type as EventType;
  if (!eventType.enumValues.includes(type)) throw new InputError(`\`type\` must be one of ${eventType.enumValues.join(", ")}.`);
  const key = optionalString(body.key, "key", 200);
  const at = optionalDate(body.at, "at") ?? new Date();
  const reason = optionalString(body.reason, "reason", 1000);
  const seconds = readSeconds(body);
  const coins = optionalNumber(body.coins, "coins", { max: 1e12 });
  const amountCents = type === "fined" ? readCents(body) : undefined;
  if (type === "fined" && !amountCents) throw new InputError("A fine needs `amount` (dollars) or `amountCents`.");

  const raw = body.project;
  if (raw !== undefined && (typeof raw !== "object" || raw === null || Array.isArray(raw)))
    throw new InputError("`project` must be an object with at least an `id`.");
  const projectInput = raw as Record<string, unknown> | undefined;
  const externalId = projectInput ? optionalString(projectInput.id ?? projectInput.externalId, "project.id", 200) : undefined;
  if (type !== "fined" && !externalId) throw new InputError("`project.id` is required.");
  const details = projectInput
    ? {
        title: optionalString(projectInput.title, "project.title", 300),
        url: optionalString(projectInput.url, "project.url", 1000),
        author: optionalString(projectInput.author, "project.author", 200),
        authorSlackId: slackIdInput(projectInput.slackId),
      }
    : {};

  return db.transaction(async (tx) => {
    if (key) {
      const [existing] = await tx
        .select()
        .from(projectEvents)
        .where(and(eq(projectEvents.trackerId, tracker.id), eq(projectEvents.key, key)));
      if (existing) {
        const [project] = existing.projectId
          ? await tx.select().from(projects).where(eq(projects.id, existing.projectId))
          : [null];
        return { replayed: true, event: existing, project: project ?? null };
      }
    }

    let project: Project | null = null;
    if (externalId) {
      const defined = Object.fromEntries(Object.entries(details).filter(([, value]) => value !== undefined));
      [project] = await tx
        .insert(projects)
        .values({ trackerId: tracker.id, externalId, ...defined })
        .onConflictDoUpdate({ target: [projects.trackerId, projects.externalId], set: { ...defined, updatedAt: new Date() } })
        .returning();

      const patch: Partial<Project> = { updatedAt: new Date() };
      if (seconds !== undefined) patch.approvedSeconds = seconds;
      if (type === "approved" || type === "paid_out") {
        if ((seconds ?? project.approvedSeconds) <= 0) throw new InputError("Send `hours` or `seconds` the first time a project is approved or paid out.");
        if (type === "approved") {
          patch.status = project.status === "paid_out" ? "paid_out" : "approved";
          patch.approvedAt = project.approvedAt ?? at;
        } else {
          patch.status = "paid_out";
          patch.paidOutAt = at;
          patch.approvedAt = project.approvedAt ?? at;
          if (coins !== undefined) patch.coins = coins;
        }
      }
      if (type === "recalled") {
        patch.status = "recalled";
        patch.recalledAt = at;
      }
      [project] = await tx.update(projects).set(patch).where(eq(projects.id, project.id)).returning();
    }

    const [event] = await tx
      .insert(projectEvents)
      .values({
        trackerId: tracker.id,
        projectId: project?.id ?? null,
        type,
        approvedSeconds: seconds ?? null,
        coins: coins ?? null,
        amountCents: amountCents ?? null,
        reason: reason ?? null,
        key: key ?? null,
        at,
      })
      .returning();
    return { replayed: false, event, project };
  });
}

function slackIdInput(value: unknown) {
  const id = optionalString(value, "project.slackId", 30);
  if (id !== undefined && !isSlackId(id)) throw new InputError("`project.slackId` should look like U01ABCDEF.");
  return id;
}

export function projectJson(project: Project, rateCents: number) {
  const counts = project.status === "approved" || project.status === "paid_out";
  const earned = Math.round((project.approvedSeconds * rateCents) / 36_000);
  return {
    id: project.externalId,
    title: project.title,
    url: project.url,
    author: project.author,
    slackId: project.authorSlackId,
    status: project.status,
    hours: Math.round(project.approvedSeconds / 36) / 100,
    wps: Math.round(project.approvedSeconds / 360) / 100,
    earnedCents: counts ? earned : 0,
    coins: project.coins,
    approvedAt: project.approvedAt,
    paidOutAt: project.paidOutAt,
    recalledAt: project.recalledAt,
  };
}
