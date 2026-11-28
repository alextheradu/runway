import "server-only";
import { and, eq, inArray, like, or, sql } from "drizzle-orm";
import { db, projectEvents, projects, trackers, type Tracker } from "./db";
import { isSlackId } from "./slack";
import { entryAuthor, entryTitle, fetchShipsEntries, sameProgram } from "./ships";

export const shipsPrefix = "ships:";
const chunk = 500;

/**
 * Pull the tracker's program from Ships and upsert every entry as an approved project.
 * Ships only knows approvals, so paid-out and recalled projects (set through the API) keep
 * their status, and projects that age out of Ships' window are left alone.
 */
export async function syncShips(tracker: Pick<Tracker, "id" | "shipsYsws">): Promise<{ added: number }> {
  const program = tracker.shipsYsws;
  if (!program) return { added: 0 };
  const entries = (await fetchShipsEntries()).filter((entry) => sameProgram(entry.ysws, program));

  const rows = entries.map((entry) => ({
    trackerId: tracker.id,
    externalId: `${shipsPrefix}${entry.id}`,
    title: entryTitle(entry),
    url: entry.demoUrl ?? entry.codeUrl,
    author: entryAuthor(entry),
    authorSlackId: isSlackId(entry.slackId) ? entry.slackId : null,
    status: "approved" as const,
    approvedSeconds: Math.round(entry.hours * 3600),
    approvedAt: entry.approvedAt,
    updatedAt: new Date(),
  }));

  const before = await countShipsProjects(tracker.id);
  await db.transaction(async (tx) => {
    for (let index = 0; index < rows.length; index += chunk) {
      const batch = rows.slice(index, index + chunk);
      await tx
        .insert(projects)
        .values(batch)
        .onConflictDoUpdate({
          target: [projects.trackerId, projects.externalId],
          set: {
            title: sql`excluded.title`,
            url: sql`excluded.url`,
            author: sql`excluded.author`,
            authorSlackId: sql`excluded.author_slack_id`,
            approvedSeconds: sql`excluded.approved_seconds`,
            approvedAt: sql`coalesce(${projects.approvedAt}, excluded.approved_at)`,
            updatedAt: sql`excluded.updated_at`,
          },
          // Skip untouched rows so "Updated" keeps meaning something.
          setWhere: or(
            sql`${projects.title} is distinct from excluded.title`,
            sql`${projects.url} is distinct from excluded.url`,
            sql`${projects.author} is distinct from excluded.author`,
            sql`${projects.authorSlackId} is distinct from excluded.author_slack_id`,
            sql`${projects.approvedSeconds} <> excluded.approved_seconds`,
            sql`${projects.approvedAt} is null`,
          ),
        });

      const saved = await tx
        .select({ id: projects.id, externalId: projects.externalId, approvedSeconds: projects.approvedSeconds, approvedAt: projects.approvedAt })
        .from(projects)
        .where(and(eq(projects.trackerId, tracker.id), inArray(projects.externalId, batch.map((row) => row.externalId))));
      if (saved.length)
        await tx
          .insert(projectEvents)
          .values(
            saved.map((project) => ({
              trackerId: tracker.id,
              projectId: project.id,
              type: "approved" as const,
              approvedSeconds: project.approvedSeconds,
              key: `${project.externalId}:approved`,
              at: project.approvedAt ?? new Date(),
            })),
          )
          .onConflictDoNothing();
    }
    await tx.update(trackers).set({ shipsSyncedAt: new Date() }).where(eq(trackers.id, tracker.id));
  });

  return { added: Math.max(0, (await countShipsProjects(tracker.id)) - before) };
}

/** Drop imported projects (and their events) when the tracker stops importing or switches program. */
export async function clearShipsProjects(trackerId: string) {
  await db.delete(projects).where(and(eq(projects.trackerId, trackerId), like(projects.externalId, `${shipsPrefix}%`)));
}

async function countShipsProjects(trackerId: string) {
  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(projects)
    .where(and(eq(projects.trackerId, trackerId), like(projects.externalId, `${shipsPrefix}%`)));
  return count;
}
