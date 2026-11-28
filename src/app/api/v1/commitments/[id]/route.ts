import { and, eq } from "drizzle-orm";
import { commitments, commitmentStatus, db } from "@/lib/db";
import { handleInput, InputError, json, problem, withTracker } from "@/lib/api/http";

export async function PATCH(request: Request, { params }: RouteContext<"/api/v1/commitments/[id]">) {
  const { id } = await params;
  return withTracker(request, (tracker, body) =>
    handleInput(async () => {
      const where = and(eq(commitments.trackerId, tracker.id), eq(commitments.externalId, id));
      const [existing] = await db.select().from(commitments).where(where);
      if (!existing) return problem(404, "No commitment with that id.");

      const changes: Partial<typeof commitments.$inferInsert> = {};
      if (body.status !== undefined) {
        const status = body.status as (typeof commitmentStatus.enumValues)[number];
        if (!commitmentStatus.enumValues.includes(status)) throw new InputError(`\`status\` must be one of ${commitmentStatus.enumValues.join(", ")}.`);
        if (existing.repeats && status === "paid") throw new InputError("A repeating commitment can't be `paid`; use `cancelled` to stop it.");
        const closed = status === "paid" || status === "cancelled";
        Object.assign(changes, { status, closedAt: closed ? new Date() : null });
      }
      if (body.refunded !== undefined) {
        if (typeof body.refunded !== "boolean") throw new InputError("`refunded` must be true or false.");
        if (!existing.refundCents) throw new InputError("This commitment wasn't logged with a `refund`.");
        Object.assign(changes, { refundedAt: body.refunded ? new Date() : null, refundTransactionId: null });
      }
      if (!Object.keys(changes).length) throw new InputError("Send `status` and/or `refunded`.");

      const [row] = await db.update(commitments).set(changes).where(where).returning();
      return json({ id: row.externalId, status: row.status, refunded: row.refundCents ? !!row.refundedAt : null });
    }),
  );
}
