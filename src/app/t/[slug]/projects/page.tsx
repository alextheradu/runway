import type { Metadata } from "next";
import Link from "next/link";
import type { ProjectStatus } from "@/lib/db";
import { formatCents } from "@/lib/money";
import { getOverview } from "@/lib/overview";
import { fetchShipsPrograms, sameProgram } from "@/lib/ships";
import { getTrackerOr404 } from "@/lib/trackers";
import { countsForIncome, earnedCents, matchFines, memoMatches, memoPatterns } from "@/lib/wps";
import { buttonClass } from "@/components/ui/Button";
import { Avatar } from "@/components/ui/Avatar";
import { Chip, type Tone } from "@/components/ui/Chip";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { numClass, Table } from "@/components/ui/Table";
import { FineButton } from "@/components/projects/FineButton";
import styles from "@/components/projects/projects.module.css";

export const metadata: Metadata = { title: "Projects" };

// Navigating between tracker pages keeps the current page on screen until the next one is ready,
// instead of flashing a skeleton. That is a blocking navigation on purpose, so skip the instant check.
export const instant = false;

const statusTone: Record<ProjectStatus, Tone> = { pending: "neutral", approved: "blue", paid_out: "ok", recalled: "danger" };
const statusLabel: Record<ProjectStatus, string> = { pending: "Pending", approved: "Approved", paid_out: "Paid out", recalled: "Recalled" };
const filters = ["all", "approved", "paid_out", "recalled", "pending"] as const;
const shortDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

export default function ProjectsPage(props: PageProps<"/t/[slug]/projects">) {
  return <Projects {...props} />;
}

async function Projects({ params, searchParams }: PageProps<"/t/[slug]/projects">) {
  const { slug } = await params;
  const query = await searchParams;
  const filter = filters.find((item) => item === query.status) ?? "all";
  const { tracker } = await getTrackerOr404(slug);
  const [overview, shipsCounts] = await Promise.all([
    getOverview(tracker),
    tracker.shipsYsws ? fetchShipsPrograms().catch(() => null) : null,
  ]);
  const { wps } = overview;
  const fromShips = (externalId: string) => externalId.startsWith("ships:");
  const imported = overview.projectList.filter((project) => fromShips(project.externalId)).length;
  const shipsTotal = shipsCounts && tracker.shipsYsws
    ? Object.entries(shipsCounts).find(([name]) => sameProgram(name, tracker.shipsYsws!))?.[1]
    : undefined;

  const shown = overview.projectList.filter((project) => filter === "all" || project.status === filter);
  const count = (status: ProjectStatus) => overview.projectList.filter((project) => project.status === status).length;
  const titles = new Map(overview.projectList.map((project) => [project.id, project.title ?? project.externalId]));

  const fineTransfers = overview.transactionList.filter(
    (txn) => txn.amountCents < 0 && memoMatches(txn.memo, memoPatterns(tracker.fineMemo)),
  );
  const fines = matchFines(
    overview.fineEvents.map((item) => ({ id: item.id, amountCents: item.amountCents ?? 0, at: item.at })),
    fineTransfers,
  );
  const pendingIds = new Set(fines.pending.map((item) => item.id));
  const unreportedTransfers = fineTransfers.filter((txn) => !fines.usedTransfers.has(txn.id));

  return (
    <>
      <PageHeader
        title="Projects"
        actions={
          <>
            <FineButton
              trackerId={tracker.id}
              projects={overview.projectList.map((project) => ({ id: project.externalId, title: project.title ?? project.externalId }))}
            />
            <Link href={`/t/${slug}/api-keys`} className={buttonClass()}>
              API
            </Link>
          </>
        }
      />

      <div className="stack">
        <dl className={styles.stats}>
          <div>
            <dt>WPS</dt>
            <dd>{wps.wps.toLocaleString("en-US", { maximumFractionDigits: 1 })}</dd>
          </div>
          <div>
            <dt>Earned</dt>
            <dd>{formatCents(wps.earnedCents, { whole: true })}</dd>
          </div>
          <div>
            <dt>Received</dt>
            <dd>{formatCents(wps.receivedCents, { whole: true })}</dd>
          </div>
          <div>
            <dt>Expected</dt>
            <dd data-tone={wps.expectedCents < 0 ? "neg" : undefined}>{formatCents(wps.expectedCents, { whole: true, signed: true })}</dd>
          </div>
          <div>
            <dt>Rate</dt>
            <dd>{formatCents(tracker.wpsRateCents, { whole: true })}/WP</dd>
          </div>
        </dl>

        <Panel title="Projects" hint={`${overview.projectList.length}`}>
          {tracker.shipsYsws && (
            <p className={styles.source}>
              Importing <strong>{tracker.shipsYsws}</strong> from{" "}
              <a href="https://ships.hackclub.com" target="_blank" rel="noreferrer">
                Ships
              </a>{" "}
              on every sync · {imported.toLocaleString("en-US")}
              {shipsTotal !== undefined && ` of ${shipsTotal.toLocaleString("en-US")}`} imported
              {shipsTotal !== undefined && imported < shipsTotal && " (Ships only shares about the last 90 days)"}
            </p>
          )}
          <nav className={styles.filters} aria-label="Status">
            {filters.map((item) => (
              <Link
                key={item}
                href={item === "all" ? `/t/${slug}/projects` : `/t/${slug}/projects?status=${item}`}
                className={buttonClass({ size: "sm", variant: item === filter ? "primary" : "quiet" })}
                aria-current={item === filter ? "page" : undefined}
              >
                {item === "all" ? "All" : statusLabel[item]}
                {item !== "all" && ` ${count(item)}`}
              </Link>
            ))}
          </nav>
          {shown.length === 0 ? (
            <EmptyState title="No projects">
              {overview.projectList.length ? undefined : (
                <>
                  Send them from your YSWS with the <Link href={`/t/${slug}/api-keys`}>API</Link>, or import them from Ships in{" "}
                  <Link href={`/t/${slug}/settings`}>settings</Link>.
                </>
              )}
            </EmptyState>
          ) : (
            <Table>
              <thead>
                <tr>
                  <th>Project</th>
                  <th>Status</th>
                  <th className={numClass}>Hours</th>
                  <th className={numClass}>WPS</th>
                  <th className={numClass}>Earns</th>
                  <th className={numClass}>Updated</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((project) => (
                  <tr key={project.id}>
                    <td>
                      <div className={styles.projectCell}>
                        <Avatar slackId={project.authorSlackId} label={project.author ?? project.title ?? "?"} size={28} />
                        <div>
                          <span className={styles.title}>
                            {project.url ? (
                              <a href={project.url} target="_blank" rel="noreferrer">
                                {project.title ?? project.externalId}
                              </a>
                            ) : (
                              (project.title ?? project.externalId)
                            )}
                          </span>
                          <span className={styles.meta}>
                            {project.author ? `${project.author} · ` : ""}
                            {fromShips(project.externalId) ? "Ships" : project.externalId}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td>
                      <Chip tone={statusTone[project.status]}>{statusLabel[project.status]}</Chip>
                    </td>
                    <td className={numClass}>{(project.approvedSeconds / 3600).toFixed(1)}</td>
                    <td className={numClass}>{(project.approvedSeconds / 36000).toFixed(2)}</td>
                    <td className={`${numClass} ${countsForIncome(project) ? "" : styles.struck}`}>
                      {formatCents(earnedCents(project.approvedSeconds, tracker.wpsRateCents))}
                    </td>
                    <td className={`${numClass} ${styles.dim}`}>{shortDate.format(project.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Panel>

        <Panel title="Fines" hint={`${formatCents(wps.finesPaidCents)} paid${wps.finesPendingCents ? ` · ${formatCents(wps.finesPendingCents)} due` : ""}`}>
          {overview.fineEvents.length === 0 && unreportedTransfers.length === 0 ? (
            <EmptyState title="No fines" />
          ) : (
            <Table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>For</th>
                  <th>Status</th>
                  <th className={numClass}>Amount</th>
                </tr>
              </thead>
              <tbody>
                {overview.fineEvents.map((item) => (
                  <tr key={item.id}>
                    <td className={styles.dim}>{shortDate.format(item.at)}</td>
                    <td>
                      {item.projectId ? titles.get(item.projectId) : "—"}
                      {item.reason && <span className={styles.meta}>{item.reason}</span>}
                    </td>
                    <td>{pendingIds.has(item.id) ? <Chip tone="warn">Due</Chip> : <Chip tone="neutral">Paid on HCB</Chip>}</td>
                    <td className={numClass}>{formatCents(item.amountCents ?? 0)}</td>
                  </tr>
                ))}
                {unreportedTransfers.map((txn) => (
                  <tr key={txn.id}>
                    <td className={styles.dim}>{shortDate.format(new Date(`${txn.date}T00:00:00Z`))}</td>
                    <td>
                      {txn.memo}
                      <span className={styles.meta}>HCB</span>
                    </td>
                    <td>
                      <Chip tone="neutral">Paid</Chip>
                    </td>
                    <td className={numClass}>{formatCents(-txn.amountCents)}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Panel>
      </div>
    </>
  );
}
