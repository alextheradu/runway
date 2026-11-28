import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { loadAdminData, type Access } from "@/lib/admin";
import { isAdmin, requireUser } from "@/lib/auth/session";
import { formatCents, formatNumber } from "@/lib/money";
import { Avatar } from "@/components/ui/Avatar";
import { Chip, type Tone } from "@/components/ui/Chip";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { numClass, Table } from "@/components/ui/Table";
import { PageSkeleton } from "@/components/app/TrackerShell";
import { UserMenu } from "@/components/app/UserMenu";
import { SignOutUser } from "@/components/admin/SignOutUser";
import shell from "@/components/app/shell.module.css";
import styles from "@/components/admin/admin.module.css";

export const metadata: Metadata = { title: "Admin" };

export default function AdminPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Admin />
    </Suspense>
  );
}

const accessTone: Record<Access, Tone> = { admin: "accent", staff: "blue", member: "neutral" };
const accessLabel: Record<Access, string> = { admin: "Admin", staff: "Staff", member: "Member" };

const relative = new Intl.RelativeTimeFormat("en-US", { numeric: "auto" });
function ago(date: Date | null, now: number) {
  if (!date) return "never";
  const seconds = (date.getTime() - now) / 1000;
  const steps: [Intl.RelativeTimeFormatUnit, number][] = [
    ["year", 31_536_000],
    ["month", 2_592_000],
    ["week", 604_800],
    ["day", 86_400],
    ["hour", 3_600],
    ["minute", 60],
  ];
  for (const [unit, size] of steps) if (Math.abs(seconds) >= size) return relative.format(Math.round(seconds / size), unit);
  return "just now";
}

async function Admin() {
  const me = await requireUser("/admin");
  if (!isAdmin(me)) notFound();
  const data = await loadAdminData();
  const { now } = data;

  return (
    <>
      <header className={shell.topBar}>
        <Link href="/trackers" className={styles.back}>
          ← All trackers
        </Link>
        <UserMenu name={me.name} email={me.email} slackId={me.slackId} />
      </header>
      <main className={`${shell.page} ${styles.stack}`}>
        <PageHeader title="Admin" description="Every tracker and everyone who can sign in to Runway." />

        <div className={styles.stats}>
          <Stat label="Trackers" value={data.trackers.length} />
          <Stat label="People" value={data.users.length} />
          <Stat label="Signed in now" value={data.liveSessions} />
          <Stat label="Invited, not signed in" value={data.invites.length} />
        </div>

        <Panel title="Trackers" hint="Admins can open any tracker, even ones they aren't a member of.">
          {data.trackers.length === 0 ? (
            <EmptyState title="No trackers yet" />
          ) : (
            <Table>
              <thead>
                <tr>
                  <th>Tracker</th>
                  <th className={numClass}>Members</th>
                  <th className={numClass}>Balance</th>
                  <th>Last sync</th>
                  <th>Created</th>
                </tr>
              </thead>
              <tbody>
                {data.trackers.map((tracker) => (
                  <tr key={tracker.id}>
                    <td>
                      <Link href={`/t/${tracker.slug}`} className={styles.trackerLink}>
                        {tracker.hcbLogo ? (
                          // eslint-disable-next-line @next/next/no-img-element -- HCB-hosted logo
                          <img className={styles.orgLogo} src={tracker.hcbLogo} alt="" />
                        ) : (
                          <span className={styles.orgLogo} aria-hidden />
                        )}
                        <span className={styles.whoText}>
                          <strong>{tracker.name}</strong>
                          <span className={styles.sub}>hcb/{tracker.hcbSlug}</span>
                        </span>
                      </Link>
                    </td>
                    <td className={numClass}>{formatNumber(tracker.members)}</td>
                    <td className={numClass}>{formatCents(tracker.balanceCents, { whole: true })}</td>
                    <td>
                      {tracker.syncError ? (
                        <Chip tone="danger">Failing</Chip>
                      ) : (
                        <span className={tracker.lastSyncedAt ? undefined : styles.muted}>{ago(tracker.lastSyncedAt, now)}</span>
                      )}
                    </td>
                    <td>
                      <span className={styles.whoText}>
                        <span>{ago(tracker.createdAt, now)}</span>
                        {tracker.creatorEmail && <span className={styles.sub}>{tracker.creatorEmail}</span>}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Panel>

        <Panel title="People" hint="Everyone who has signed in. Signing someone out ends all their sessions; they can sign back in.">
          <Table>
            <thead>
              <tr>
                <th>Person</th>
                <th>Access</th>
                <th className={numClass}>Trackers</th>
                <th className={numClass}>Sessions</th>
                <th>Last sign-in</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {data.users.map((user) => (
                <tr key={user.id}>
                  <td>
                    <span className={styles.who}>
                      <Avatar slackId={user.slackId} label={user.name ?? user.email} />
                      <span className={styles.whoText}>
                        <strong>
                          {user.name ?? user.email.split("@")[0]}
                          {user.id === me.id && " (you)"}
                        </strong>
                        <span className={styles.sub}>{user.email}</span>
                      </span>
                    </span>
                  </td>
                  <td>
                    <Chip tone={accessTone[user.access]}>{accessLabel[user.access]}</Chip>
                  </td>
                  <td className={numClass}>{user.access === "admin" ? "all" : formatNumber(user.trackers)}</td>
                  <td className={numClass}>{formatNumber(user.sessions)}</td>
                  <td>{ago(user.lastLoginAt, now)}</td>
                  <td className={numClass}>
                    <SignOutUser userId={user.id} disabled={user.id === me.id || user.sessions === 0} />
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Panel>

        {data.invites.length > 0 && (
          <Panel title="Invited, not signed in" hint="Added to a tracker but hasn't signed in with Hack Club yet.">
            <Table>
              <thead>
                <tr>
                  <th>Email</th>
                  <th>Trackers</th>
                  <th>Added</th>
                </tr>
              </thead>
              <tbody>
                {data.invites.map((invite) => (
                  <tr key={invite.email}>
                    <td>{invite.email}</td>
                    <td>{invite.trackers.join(", ")}</td>
                    <td>{ago(invite.firstAdded, now)}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Panel>
        )}

        <Panel title="Access rules" hint="Set with environment variables. Change them and redeploy.">
          <dl className={styles.policy}>
            <dt>Staff domains</dt>
            <dd>
              {data.policy.staffDomains.map((domain) => (
                <Chip key={domain}>@{domain}</Chip>
              ))}
              <span className={`${styles.code} ${styles.muted}`}>STAFF_EMAIL_DOMAINS</span>
            </dd>
            <dt>Admins</dt>
            <dd>
              {data.policy.adminEmails.length ? (
                data.policy.adminEmails.map((email) => <Chip key={email}>{email}</Chip>)
              ) : (
                <span className={styles.muted}>none</span>
              )}
              <span className={`${styles.code} ${styles.muted}`}>ADMIN_EMAILS</span>
            </dd>
          </dl>
        </Panel>
      </main>
    </>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className={styles.stat}>
      <span className={styles.statLabel}>{label}</span>
      <span className={styles.statValue}>{formatNumber(value)}</span>
    </div>
  );
}
