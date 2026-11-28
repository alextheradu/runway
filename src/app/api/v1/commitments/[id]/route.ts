import { and, eq } from "drizzle-orm";
import { commitments, commitmentStatus, db } from "@/lib/db";
import { handleInput, InputError, json, problem, withTracker } from "@/lib/api/http";

export async function PATCH(request: Request, { params }: RouteContext<"/api/v1/commitments/[id]">) {
  const { id } = await params;
  return withTracker(request, (tracker, body) =>
    handleInput(async () => {
      const status = body.status as (typeof commitmentStatus.enumValues)[number];
      if (!commitmentStatus.enumValues.includes(status)) throw new InputError(`\`status\` must be one of ${commitmentStatus.enumValues.join(", ")}.`);
      const closed = status === "paid" || status === "cancelled";
      const [row] = await db
        .update(commitments)
        .set({ status, closedAt: closed ? new Date() : null })
        .where(and(eq(commitments.trackerId, tracker.id), eq(commitments.externalId, id)))
        .returning();
      if (!row) return problem(404, "No commitment with that id.");
      return json({ id: row.externalId, status: row.status });
    }),
  );
}
