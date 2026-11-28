import { eq } from "drizzle-orm";
import { db, trackers } from "@/lib/db";
import { handleInput, InputError, json, optionalNumber, withTracker } from "@/lib/api/http";

export async function PUT(request: Request) {
  return withTracker(request, (tracker, body) =>
    handleInput(async () => {
      const outstanding = optionalNumber(body.outstanding, "outstanding", { max: 1e12 });
      if (outstanding === undefined || !Number.isInteger(outstanding)) throw new InputError("`outstanding` must be a whole number.");
      const unitValue = optionalNumber(body.unitValue, "unitValue", { max: 10_000 });
      const [updated] = await db
        .update(trackers)
        .set({
          outstandingUnits: outstanding,
          outstandingUpdatedAt: new Date(),
          currencyName: tracker.currencyName ?? "coins",
          ...(unitValue !== undefined ? { unitValueMicros: Math.round(unitValue * 1_000_000) } : {}),
        })
        .where(eq(trackers.id, tracker.id))
        .returning();
      return json({ outstanding: updated.outstandingUnits, unitValueMicros: updated.unitValueMicros });
    }),
  );
}
