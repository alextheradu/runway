import { desc, eq } from "drizzle-orm";
import { db, projectEvents, projects } from "@/lib/db";
import { applyEvent, projectJson } from "@/lib/api/events";
import { handleInput, json, withTracker } from "@/lib/api/http";

export async function POST(request: Request) {
  return withTracker(request, (tracker, body) =>
    handleInput(async () => {
      const result = await applyEvent(tracker, body);
      return json(
        {
          replayed: result.replayed,
          event: { id: result.event.id, type: result.event.type, at: result.event.at },
          project: result.project ? projectJson(result.project, tracker.wpsRateCents) : null,
        },
        result.replayed ? 200 : 201,
      );
    }),
  );
}

export async function GET(request: Request) {
  return withTracker(request, async (tracker) => {
    const rows = await db
      .select({ event: projectEvents, projectId: projects.externalId })
      .from(projectEvents)
      .leftJoin(projects, eq(projects.id, projectEvents.projectId))
      .where(eq(projectEvents.trackerId, tracker.id))
      .orderBy(desc(projectEvents.at))
      .limit(100);
    return json({
      events: rows.map(({ event, projectId }) => ({
        id: event.id,
        type: event.type,
        project: projectId,
        hours: event.approvedSeconds === null ? null : Math.round(event.approvedSeconds / 36) / 100,
        coins: event.coins,
        amountCents: event.amountCents,
        reason: event.reason,
        key: event.key,
        at: event.at,
      })),
    });
  });
}
