import { Suspense, type ReactNode } from "react";
import { isAdmin, isStaff, requireUser } from "@/lib/auth/session";
import { isLive } from "@/lib/budget";
import { getTrackerOr404, listTrackersFor, loadBudgetData, todayIso } from "@/lib/trackers";
import type { Tracker } from "@/lib/db";
import { NavLinks, NavPlaceholder } from "./NavLinks";
import { OrgSwitcher, type OrgOption } from "./OrgSwitcher";
import { UserMenu } from "./UserMenu";
import styles from "./shell.module.css";

type Params = Promise<{ slug: string }>;

const toOption = ({ id, slug, name, hcbSlug, hcbLogo }: Tracker): OrgOption => ({ id, slug, name, hcbSlug, hcbLogo });

/**
 * The frame and nav are static so they are in the prerendered shell: a refresh or org switch
 * keeps the sidebar on screen, and only the small data-backed pieces stream in.
 */
export function TrackerShell({ params, children }: { params: Params; children: ReactNode }) {
  return (
    <div className={styles.frame}>
      <aside className={styles.sidebar}>
        <Suspense fallback={<div className={styles.switcherPlaceholder} aria-hidden />}>
          <Switcher params={params} />
        </Suspense>
        <Suspense fallback={<NavPlaceholder />}>
          <Nav params={params} />
        </Suspense>
        <div className={styles.sidebarFoot}>
          <Suspense fallback={<div className={styles.userPlaceholder} aria-hidden />}>
            <User />
          </Suspense>
        </div>
      </aside>
      <main className={styles.main}>
        <div className={styles.content}>
          <Suspense fallback={<PageSkeleton />}>{children}</Suspense>
        </div>
      </main>
    </div>
  );
}

async function Switcher({ params }: { params: Params }) {
  const { slug } = await params;
  const { tracker, user } = await getTrackerOr404(slug);
  const orgs = await listTrackersFor(user);
  return (
    <OrgSwitcher
      current={toOption(tracker)}
      orgs={orgs.map((row) => toOption(row.tracker))}
      canCreate={isStaff(user)}
      admin={isAdmin(user)}
    />
  );
}

async function Nav({ params }: { params: Params }) {
  const { slug } = await params;
  const { tracker } = await getTrackerOr404(slug);
  const { commitmentList } = await loadBudgetData(tracker.id);
  const open = commitmentList.filter((item) => isLive(item, todayIso(), tracker.endsOn)).length;
  return <NavLinks base={`/t/${tracker.slug}`} badges={open ? { "/commitments": String(open) } : {}} />;
}

async function User() {
  const user = await requireUser();
  return <UserMenu name={user.name} email={user.email} slackId={user.slackId} />;
}

export function PageSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading" className={styles.skeletonStack}>
      <div className={`${styles.skeleton} ${styles.skeletonTitle}`} />
      <div className={`${styles.skeleton} ${styles.skeletonHero}`} />
      <div className={`${styles.skeleton} ${styles.skeletonBody}`} />
    </div>
  );
}
