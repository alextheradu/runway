import { desc, eq } from "drizzle-orm";
import { db, projects } from "@/lib/db";
import { projectJson } from "@/lib/api/events";
import { json, withTracker } from "@/lib/api/http";

export async function GET(request: Request) {
  return withTracker(request, async (tracker) => {
    const rows = await db.select().from(projects).where(eq(projects.trackerId, tracker.id)).orderBy(desc(projects.updatedAt));
    return json({ projects: rows.map((project) => projectJson(project, tracker.wpsRateCents)) });
  });
}
