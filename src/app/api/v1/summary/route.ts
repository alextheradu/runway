import { json, withTracker } from "@/lib/api/http";
import { getOverview } from "@/lib/overview";

export async function GET(request: Request) {
  return withTracker(request, async (tracker) => {
    const { summary, wps } = await getOverview(tracker);
    return json({
      tracker: { name: tracker.name, hcb: tracker.hcbSlug, syncedAt: tracker.lastSyncedAt },
      health: summary.health,
      balanceCents: summary.balanceCents,
      freeCents: summary.freeCents,
      refundsDueCents: summary.refundsDueCents,
      held: {
        committedCents: summary.committedCents,
        plannedCents: tracker.countPlanned ? summary.plannedCents : 0,
        currencyCents: summary.liabilityCents,
        finesPendingCents: summary.finesPendingCents,
        reserveCents: summary.reserveCents,
      },
      wps: {
        wps: wps.wps,
        rateCents: tracker.wpsRateCents,
        earnedCents: wps.earnedCents,
        receivedCents: wps.receivedCents,
        expectedCents: wps.expectedCents,
        finesPaidCents: wps.finesPaidCents,
        recalled: wps.recalledCount,
      },
      currency: tracker.currencyName
        ? { name: tracker.currencyName, outstanding: tracker.outstandingUnits, unitValueMicros: tracker.unitValueMicros }
        : null,
    });
  });
}
