import { and, eq, max, sql } from "drizzle-orm";
import { categories, commitmentKind, commitmentRepeat, commitments, commitmentStatus, db, trackers } from "@/lib/db";
import { handleInput, InputError, json, optionalString, readCents, withTracker } from "@/lib/api/http";

const isoDay = (value: unknown, name: string) => {
  const day = optionalString(value, name, 10);
  if (day && !/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new InputError(`\`${name}\` must be a YYYY-MM-DD date.`);
  return day ?? null;
};

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function findBudgetLine(tx: Tx, trackerId: string, externalId: string, name: string) {
  // Serialize the first line creation when several commitments arrive together.
  await tx.select({ id: trackers.id }).from(trackers).where(eq(trackers.id, trackerId)).for("no key update");

  const [existing] = await tx.select({ categoryId: commitments.categoryId }).from(commitments)
    .where(and(eq(commitments.trackerId, trackerId), eq(commitments.externalId, externalId)));
  if (existing?.categoryId) return existing.categoryId;

  const [line] = await tx.select({ id: categories.id }).from(categories)
    .where(and(eq(categories.trackerId, trackerId), sql`lower(trim(${categories.name})) = lower(${name})`))
    .orderBy(categories.sortOrder, categories.id).limit(1);
  if (line) return line.id;

  const [{ last }] = await tx.select({ last: max(categories.sortOrder) }).from(categories)
    .where(eq(categories.trackerId, trackerId));
  const [created] = await tx.insert(categories)
    .values({ trackerId, name, sortOrder: (last ?? -1) + 1 }).returning({ id: categories.id });
  return created.id;
}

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
      // Named lines are matched case-insensitively and created on first use. Shop orders default to Shop.
      const budgetLine = optionalString(body.budgetLine, "budgetLine", 60) ?? (kind === "shop" ? "Shop" : undefined);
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
      const row = await db.transaction(async (tx) => {
        const categoryId = budgetLine ? await findBudgetLine(tx, tracker.id, externalId, budgetLine) : null;
        const [saved] = await tx.insert(commitments)
          .values({ ...values, trackerId: tracker.id, externalId, createdByEmail: "api", categoryId })
          .onConflictDoUpdate({
            target: [commitments.trackerId, commitments.externalId],
            set: { ...values, categoryId: sql`coalesce(${commitments.categoryId}, excluded.category_id)` },
          }).returning();
        return saved;
      });
      return json(
        {
          id: row.externalId,
          title: row.title,
          amountCents: row.unitCents,
          kind: row.kind,
          categoryId: row.categoryId,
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
