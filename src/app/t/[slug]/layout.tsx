import { Suspense } from "react";
import { isLive } from "@/lib/budget";
import { getTrackerOr404, loadBudgetData, todayIso } from "@/lib/trackers";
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
  const { commitmentList } = await loadBudgetData(tracker.id);
  return (
    <TrackerShell tracker={tracker} user={user} openCount={commitmentList.filter((item) => isLive(item, todayIso(), tracker.endsOn)).length}>
      {children}
    </TrackerShell>
  );
}
