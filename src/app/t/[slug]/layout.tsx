import { Suspense } from "react";
import { isLive } from "@/lib/budget";
import { isStaff } from "@/lib/auth/session";
import { getTrackerOr404, listTrackersFor, loadBudgetData, todayIso } from "@/lib/trackers";
import { ShellSkeleton, TrackerShell } from "@/components/app/TrackerShell";

export default function TrackerLayout({ children, params }: LayoutProps<"/t/[slug]">) {
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <Shell params={params}>{children}</Shell>
    </Suspense>
  );
}

async function Shell({ params, children }: { params: LayoutProps<"/t/[slug]">["params"]; children: React.ReactNode }) {
  const { slug } = await params;
  const { tracker, user } = await getTrackerOr404(slug);
  const [{ commitmentList }, orgs] = await Promise.all([loadBudgetData(tracker.id), listTrackersFor(user)]);
  return (
    <TrackerShell
      tracker={tracker}
      orgs={orgs.map((row) => row.tracker)}
      canCreate={isStaff(user)}
      user={user}
      openCount={commitmentList.filter((item) => isLive(item, todayIso(), tracker.endsOn)).length}>
      {children}
    </TrackerShell>
  );
}
