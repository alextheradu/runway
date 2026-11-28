import { commitmentKind, commitments, commitmentStatus, db } from "@/lib/db";
import { handleInput, InputError, json, optionalString, readCents, withTracker } from "@/lib/api/http";

export async function POST(request: Request) {
  return withTracker(request, (tracker, body) =>
    handleInput(async () => {
      const externalId = optionalString(body.id, "id", 200);
      if (!externalId) throw new InputError("`id` is required: your id for this order or purchase.");
      const title = optionalString(body.title, "title", 140);
      if (!title) throw new InputError("`title` is required.");
      const unitCents = readCents(body);
      if (!unitCents) throw new InputError("`amount` (dollars) or `amountCents` is required.");
      const kind = (body.kind ?? "shop") as (typeof commitmentKind.enumValues)[number];
      if (!commitmentKind.enumValues.includes(kind)) throw new InputError(`\`kind\` must be one of ${commitmentKind.enumValues.join(", ")}.`);
      const status = (body.status ?? "committed") as (typeof commitmentStatus.enumValues)[number];
      if (!commitmentStatus.enumValues.includes(status)) throw new InputError(`\`status\` must be one of ${commitmentStatus.enumValues.join(", ")}.`);
      const closed = status === "paid" || status === "cancelled";
      const values = { title, unitCents, quantity: 1, kind, status, closedAt: closed ? new Date() : null, notes: optionalString(body.notes, "notes", 2000) ?? null };
      const [row] = await db
        .insert(commitments)
        .values({ ...values, trackerId: tracker.id, externalId, createdByEmail: "api" })
        .onConflictDoUpdate({ target: [commitments.trackerId, commitments.externalId], set: values })
        .returning();
      return json({ id: row.externalId, title: row.title, amountCents: row.unitCents, kind: row.kind, status: row.status }, 201);
    }),
  );
}
