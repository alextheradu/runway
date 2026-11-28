import { commitmentKind, commitmentRepeat, commitments, commitmentStatus, db } from "@/lib/db";
import { handleInput, InputError, json, optionalString, readCents, withTracker } from "@/lib/api/http";

const isoDay = (value: unknown, name: string) => {
  const day = optionalString(value, name, 10);
  if (day && !/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new InputError(`\`${name}\` must be a YYYY-MM-DD date.`);
  return day ?? null;
};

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
      const repeats = (body.repeats ?? null) as (typeof commitmentRepeat.enumValues)[number] | null;
      if (repeats !== null && !commitmentRepeat.enumValues.includes(repeats))
        throw new InputError(`\`repeats\` must be one of ${commitmentRepeat.enumValues.join(", ")}, or null.`);
      if (repeats && status === "paid") throw new InputError("A repeating commitment can't be `paid`; use `cancelled` to stop it.");
      const dueOn = isoDay(body.dueOn, "dueOn");
      const endsOn = repeats ? isoDay(body.endsOn, "endsOn") : null;
      const refundCents = repeats ? null : (readCents(body, "refund") ?? null);
      if (refundCents !== null && refundCents > unitCents) throw new InputError("`refund` can't be more than `amount`.");
      const closed = status === "paid" || status === "cancelled";
      const values = {
        title,
        unitCents,
        quantity: 1,
        kind,
        status,
        dueOn,
        repeats,
        endsOn,
        refundCents: refundCents || null,
        closedAt: closed ? new Date() : null,
        notes: optionalString(body.notes, "notes", 2000) ?? null,
      };
      const [row] = await db
        .insert(commitments)
        .values({ ...values, trackerId: tracker.id, externalId, createdByEmail: "api" })
        .onConflictDoUpdate({ target: [commitments.trackerId, commitments.externalId], set: values })
        .returning();
      return json(
        {
          id: row.externalId,
          title: row.title,
          amountCents: row.unitCents,
          kind: row.kind,
          status: row.status,
          repeats: row.repeats,
          endsOn: row.endsOn,
          refundCents: row.refundCents,
        },
        201,
      );
    }),
  );
}
