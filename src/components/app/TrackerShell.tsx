import Link from "next/link";
import type { ReactNode } from "react";
import type { Tracker, User } from "@/lib/db";
import { Logo } from "./Logo";
import { NavLinks } from "./NavLinks";
import { UserMenu } from "./UserMenu";
import styles from "./shell.module.css";

export function TrackerShell({ tracker, user, openCount, children }: { tracker: Tracker; user: User; openCount: number; children: ReactNode }) {
  const base = `/t/${tracker.slug}`;
  return (
    <div className={styles.frame}>
      <aside className={styles.sidebar}>
        <Logo />
        <Link href="/trackers" className={styles.switcher} title="All trackers">
          {tracker.hcbLogo ? (
            <img className={styles.orgLogo} src={tracker.hcbLogo} alt="" />
          ) : (
            <span className={styles.orgLogo} aria-hidden />
          )}
          <span className={styles.switcherText}>
            <span className={styles.switcherName}>{tracker.name}</span>
            <span className={styles.switcherSub}>hcb/{tracker.hcbSlug}</span>
          </span>
          <span className={styles.switcherChevron} aria-hidden>
            ⇅
          </span>
        </Link>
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
        <Logo />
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
