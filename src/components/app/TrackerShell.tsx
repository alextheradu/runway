import type { ReactNode } from "react";
import type { Tracker, User } from "@/lib/db";
import { NavLinks } from "./NavLinks";
import { OrgSwitcher, type OrgOption } from "./OrgSwitcher";
import { UserMenu } from "./UserMenu";
import styles from "./shell.module.css";

const toOption = ({ id, slug, name, hcbSlug, hcbLogo }: Tracker): OrgOption => ({ id, slug, name, hcbSlug, hcbLogo });

export function TrackerShell({
  tracker,
  orgs,
  canCreate,
  user,
  openCount,
  children,
}: {
  tracker: Tracker;
  orgs: Tracker[];
  canCreate: boolean;
  user: User;
  openCount: number;
  children: ReactNode;
}) {
  const base = `/t/${tracker.slug}`;
  return (
    <div className={styles.frame}>
      <aside className={styles.sidebar}>
        <OrgSwitcher current={toOption(tracker)} orgs={orgs.map(toOption)} canCreate={canCreate} />
        <NavLinks
          base={base}
          items={[
            { href: "", label: "Overview" },
            { href: "/projects", label: "Projects" },
            { href: "/commitments", label: "Commitments", badge: openCount ? String(openCount) : undefined },
            { href: "/ledger", label: "Ledger" },
            { href: "/budget", label: "Budget" },
            { href: "/settings", label: "Settings" },
            { href: "/api-keys", label: "API" },
          ]}
        />
        <div className={styles.sidebarFoot}>
          <UserMenu name={user.name} email={user.email} slackId={user.slackId} />
        </div>
      </aside>
      <main className={styles.main}>
        <div className={styles.content}>{children}</div>
      </main>
    </div>
  );
}

export function ShellSkeleton() {
  return (
    <div className={styles.frame}>
      <aside className={styles.sidebar}>
        <div className={`${styles.skeleton} ${styles.skeletonSwitcher}`} />
      </aside>
      <main className={styles.main}>
        <div className={styles.content}>
          <PageSkeleton />
        </div>
      </main>
    </div>
  );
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
