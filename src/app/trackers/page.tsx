import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { isAdmin, isStaff, requireUser } from "@/lib/auth/session";
import { formatCents } from "@/lib/money";
import { getOverview } from "@/lib/overview";
import { listTrackersFor } from "@/lib/trackers";
import { ButtonLink } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { UserMenu } from "@/components/app/UserMenu";
import { PageSkeleton } from "@/components/app/TrackerShell";
import shell from "@/components/app/shell.module.css";
import styles from "./trackers.module.css";

export const metadata: Metadata = { title: "Trackers" };

export default function TrackersPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <TrackerList />
    </Suspense>
  );
}

async function TrackerList() {
  const user = await requireUser("/trackers");
  const rows = await listTrackersFor(user);
  const overviews = await Promise.all(rows.map((row) => getOverview(row.tracker)));
  const staff = isStaff(user);
  const admin = isAdmin(user);

  return (
    <>
      <header className={shell.topBar}>
        <UserMenu name={user.name} email={user.email} slackId={user.slackId} />
      </header>
      <main className={shell.page}>
        <PageHeader
          title="Trackers"
          actions={
            (admin || (staff && rows.length > 0)) && (
              <>
                {admin && <ButtonLink href="/admin">Admin</ButtonLink>}
                {staff && rows.length > 0 && (
                  <ButtonLink href="/trackers/new" variant="primary">
                    New tracker
                  </ButtonLink>
                )}
              </>
            )
          }
        />
        {rows.length === 0 ? (
          <EmptyState
            title="No trackers yet"
            action={
              staff ? (
                <ButtonLink href="/trackers/new" variant="primary">
                  New tracker
                </ButtonLink>
              ) : undefined
            }
          >
            {!staff && <>Ask your POC to add you to one. You&apos;re signed in as {user.email}.</>}
          </EmptyState>
        ) : (
          <ul className={styles.list} role="list">
            {rows.map(({ tracker, admin }, index) => {
              const { summary, wps } = overviews[index];
              const over = summary.freeCents < 0;
              return (
                <li key={tracker.id}>
                  <Link href={`/t/${tracker.slug}`} className={styles.row}>
                    {tracker.hcbLogo ? (
                      <img className={styles.logo} src={tracker.hcbLogo} alt="" />
                    ) : (
                      <span className={styles.logo} aria-hidden />
                    )}
                    <span className={styles.name}>
                      <strong>{tracker.name}</strong>
                      <span>
                        hcb/{tracker.hcbSlug}
                        {admin && " · admin"}
                      </span>
                    </span>
                    <span className={styles.figure}>
                      <span>WPS</span>
                      <strong>{wps.wps.toLocaleString("en-US", { maximumFractionDigits: 1 })}</strong>
                    </span>
                    <span className={styles.figure}>
                      <span>Balance</span>
                      <strong>{formatCents(summary.balanceCents, { whole: true })}</strong>
                    </span>
                    <span className={`${styles.figure} ${styles.figureFree}`}>
                      <span>Free</span>
                      <strong className={over ? styles.over : undefined}>{formatCents(summary.freeCents, { whole: true })}</strong>
                    </span>
                    <span className={styles.status}>
                      {summary.health === "over" ? (
                        <Chip tone="danger">Over</Chip>
                      ) : summary.health === "tight" ? (
                        <Chip tone="warn">Tight</Chip>
                      ) : (
                        <Chip tone="ok">On track</Chip>
                      )}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </>
  );
}
