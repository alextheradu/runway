import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { addDays, isLive, nextCharge, uncategorizedOut } from "@/lib/budget";
import { formatCents, formatNumber } from "@/lib/money";
import { getOverview } from "@/lib/overview";
import { setupCookie, setupFinished, setupSteps } from "@/lib/setup";
import { isStale } from "@/lib/sync";
import { getTrackerOr404, listMembers } from "@/lib/trackers";
import { Chip } from "@/components/ui/Chip";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { AffordCheck } from "@/components/app/AffordCheck";
import { BudgetLinesTable } from "@/components/app/BudgetLinesTable";
import { FreeBreakdown } from "@/components/app/FreeBreakdown";
import { RunwayBar } from "@/components/app/RunwayBar";
import { SetupChecklist } from "@/components/app/SetupChecklist";
import { SpendChart } from "@/components/app/SpendChart";
import { SyncButton } from "@/components/app/SyncButton";
import { CommitmentList } from "@/components/commitments/CommitmentList";
import { NewCommitmentButton } from "@/components/commitments/NewCommitmentButton";
import styles from "@/components/app/overview.module.css";

export const metadata: Metadata = { title: "Overview" };

// Navigating between tracker pages keeps the current page on screen until the next one is ready,
// instead of flashing a skeleton. That is a blocking navigation on purpose, so skip the instant check.
export const instant = false;

export default function OverviewPage({ params }: PageProps<"/t/[slug]">) {
  return <Overview params={params} />;
}

const shortDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const dateLabel = (iso: string) => shortDate.format(new Date(`${iso}T00:00:00Z`));

async function Overview({ params }: { params: PageProps<"/t/[slug]">["params"] }) {
  const { slug } = await params;
  const { tracker } = await getTrackerOr404(slug);
  const [overview, members, cookieStore] = await Promise.all([getOverview(tracker), listMembers(tracker.id), cookies()]);
  const { summary, wps, today } = overview;
  const base = `/t/${tracker.slug}`;
  const categories = overview.categoryList.map((category) => ({ id: category.id, name: category.name }));
  const open = overview.commitmentList.filter((item) => isLive(item, today, tracker.endsOn));
  const due = (item: (typeof open)[number]) => nextCharge(item, today, tracker.endsOn) ?? "9999";
  const upcoming = [...open].sort((a, b) => due(a).localeCompare(due(b))).slice(0, 5);
  const runsOutOn = summary.runwayDays !== null ? addDays(today, summary.runwayDays) : null;
  const runsOutEarly = !!runsOutOn && !!tracker.endsOn && runsOutOn < tracker.endsOn;
  const over = summary.health === "over";
  const steps = setupSteps({
    categories: overview.categoryList.length,
    rules: overview.ruleList.length,
    uncategorizedOut: uncategorizedOut(overview.transactionList, overview.ruleList).length,
    projects: overview.projectList.length,
    commitments: overview.commitmentList.length,
    members: members.length,
    endsOn: tracker.endsOn,
    shipsYsws: tracker.shipsYsws,
    currencyName: tracker.currencyName,
  });
  const showSetup = !setupFinished(steps) && !cookieStore.has(setupCookie(tracker.id));

  return (
    <>
      <PageHeader
        title={tracker.name}
        description={
          <a className={styles.hcbLink} href={`https://hcb.hackclub.com/${tracker.hcbSlug}`} target="_blank" rel="noreferrer">
            hcb/{tracker.hcbSlug} ↗
          </a>
        }
        actions={
          <SyncButton
            trackerId={tracker.id}
            lastSyncedAt={tracker.lastSyncedAt?.toISOString() ?? null}
            error={tracker.syncError}
            autoSync={isStale(tracker.lastSyncedAt)}
          />
        }
      />

      <div className={styles.grid}>
        {showSetup && <SetupChecklist trackerId={tracker.id} base={base} steps={steps} />}
        <div className={styles.split}>
          <Panel title="Free to spend" className={over ? styles.overPanel : undefined}>
            <div className={styles.heroHead}>
              <div>
                <div className={styles.heroLine}>
                  <span className={styles.hero} data-over={over || undefined}>
                    {formatCents(summary.freeCents, { whole: true })}
                  </span>
                  {summary.health === "healthy" && <Chip tone="ok">On track</Chip>}
                  {summary.health === "tight" && <Chip tone="warn">Tight</Chip>}
                  {over && <Chip tone="danger">Over</Chip>}
                </div>
                <p className={styles.heroSub}>
                  of <strong>{formatCents(summary.balanceCents, { whole: true })}</strong> on HCB
                  {summary.runwayDays !== null && (
                    <>
                      {" · "}
                      <span data-warn={runsOutEarly || undefined} title="At the last 30 days' spending pace">
                        lasts {formatNumber(summary.runwayDays)}d{runsOutOn && ` (${dateLabel(runsOutOn)})`}
                      </span>
                    </>
                  )}
                  {summary.projectedAtEndCents !== null && (
                    <>
                      {" · "}
                      <span data-warn={summary.projectedAtEndCents < 0 || undefined}>
                        {formatCents(summary.projectedAtEndCents, { whole: true })} at end
                      </span>
                    </>
                  )}
                  {summary.refundsDueCents > 0 && (
                    <>
                      {" · "}
                      <Link href={`${base}/commitments`} title="Counted as free, since it's coming back">
                        +{formatCents(summary.refundsDueCents, { whole: true })} refunds due
                      </Link>
                    </>
                  )}
                </p>
              </div>
            </div>
            <RunwayBar summary={summary} currencyName={tracker.currencyName} countPlanned={tracker.countPlanned} />
            <FreeBreakdown summary={summary} base={base} currencyName={tracker.currencyName} countPlanned={tracker.countPlanned} />
          </Panel>

          <Panel
            title="WPS income"
            action={
              <Link href={`${base}/projects`} className={styles.linkMore}>
                Projects →
              </Link>
            }
          >
            <dl className={styles.facts}>
              <div className={`${styles.fact} ${styles.factBig}`}>
                <dt>WPS</dt>
                <dd>{wps.wps.toLocaleString("en-US", { maximumFractionDigits: 1 })}</dd>
              </div>
              <div className={styles.fact}>
                <dt>Earned</dt>
                <dd>{formatCents(wps.earnedCents, { whole: true })}</dd>
              </div>
              <div className={styles.fact}>
                <dt>Received</dt>
                <dd>{formatCents(wps.receivedCents, { whole: true })}</dd>
              </div>
              <div className={styles.fact}>
                <dt>Expected</dt>
                <dd className={wps.expectedCents < 0 ? styles.neg : wps.expectedCents > 0 ? styles.pos : undefined}>
                  {formatCents(wps.expectedCents, { whole: true, signed: true })}
                </dd>
              </div>
              <div className={styles.fact}>
                <dt>Fines paid</dt>
                <dd className={wps.finesPaidCents ? styles.neg : undefined}>{formatCents(wps.finesPaidCents)}</dd>
              </div>
              {wps.finesPendingCents > 0 && (
                <div className={styles.fact}>
                  <dt>Fines due</dt>
                  <dd className={styles.neg}>{formatCents(wps.finesPendingCents)}</dd>
                </div>
              )}
              {wps.recalledCount > 0 && (
                <div className={styles.fact}>
                  <dt>Recalled</dt>
                  <dd className={styles.neg}>{wps.recalledCount}</dd>
                </div>
              )}
            </dl>
          </Panel>
        </div>

        <div className={styles.split}>
          <Panel
            title="Budget"
            action={
              <Link href={`${base}/budget`} className={styles.linkMore}>
                Edit →
              </Link>
            }
          >
            <BudgetLinesTable rollups={overview.rollups} categories={overview.categoryList} />
          </Panel>
          <Panel
            title="Coming up"
            hint={open.length ? `${open.length} · ${formatCents(summary.committedCents + summary.plannedCents, { whole: true })}` : undefined}
            action={
              <Link href={`${base}/commitments`} className={styles.linkMore}>
                All →
              </Link>
            }
          >
            {upcoming.length ? (
              <CommitmentList
                trackerId={tracker.id}
                items={upcoming}
                categories={overview.categoryList}
                suggestions={overview.suggestions}
                today={today}
                programEnd={tracker.endsOn}
                compact
              />
            ) : (
              <EmptyState title="Nothing promised" action={<NewCommitmentButton trackerId={tracker.id} categories={categories} label="Add" />} />
            )}
          </Panel>
        </div>

        <div className={styles.split}>
          <Panel title="Spent per week" hint={`${formatCents(summary.burn30Cents, { whole: true })} last 30d`}>
            <SpendChart weeks={overview.weeks} />
          </Panel>
          <Panel title="Can we afford it?">
            <AffordCheck freeCents={summary.freeCents} trackerId={tracker.id} categories={categories} />
          </Panel>
        </div>
      </div>
    </>
  );
}
