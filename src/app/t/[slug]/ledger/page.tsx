import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { categorize } from "@/lib/budget";
import { formatCents } from "@/lib/money";
import { getOverview } from "@/lib/overview";
import { getTrackerOr404 } from "@/lib/trackers";
import { memoMatches, memoPatterns } from "@/lib/wps";
import { buttonClass } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { numClass, Table } from "@/components/ui/Table";
import { PageSkeleton } from "@/components/app/TrackerShell";
import { CategorySelect } from "@/components/app/CategorySelect";
import styles from "@/components/app/transactions.module.css";

export const metadata: Metadata = { title: "Ledger" };

const pageSize = 100;
const shortDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "2-digit", timeZone: "UTC" });

export default function LedgerPage(props: PageProps<"/t/[slug]/ledger">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Ledger {...props} />
    </Suspense>
  );
}

async function Ledger({ params, searchParams }: PageProps<"/t/[slug]/ledger">) {
  const { slug } = await params;
  const query = await searchParams;
  const search = typeof query.q === "string" ? query.q.trim().toLowerCase() : "";
  const direction = query.dir === "in" || query.dir === "out" ? query.dir : "all";
  const line = typeof query.line === "string" ? query.line : "";
  const page = Math.max(1, Number(query.page) || 1);

  const { tracker } = await getTrackerOr404(slug);
  const overview = await getOverview(tracker);
  const categoryById = new Map(overview.categoryList.map((category) => [category.id, category]));
  const incomePatterns = memoPatterns(tracker.incomeMemo);
  const finePatterns = memoPatterns(tracker.fineMemo);
  const options = overview.categoryList.map((category) => ({ id: category.id, name: category.name }));

  const rows = overview.transactionList
    .map((txn) => {
      const ruleCategory = categorize({ ...txn, categoryId: null }, overview.ruleList);
      return { txn, effective: txn.categoryId ?? ruleCategory, ruleCategory };
    })
    .filter(({ txn, effective }) => {
      if (search && !`${txn.memo} ${txn.userName ?? ""} ${txn.type ?? ""}`.toLowerCase().includes(search)) return false;
      if (direction === "in" && txn.amountCents < 0) return false;
      if (direction === "out" && txn.amountCents >= 0) return false;
      if (line === "none" && effective) return false;
      if (line && line !== "none" && effective !== line) return false;
      return true;
    });
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const visible = rows.slice((page - 1) * pageSize, page * pageSize);
  const out = rows.reduce((sum, { txn }) => sum + (txn.amountCents < 0 ? -txn.amountCents : 0), 0);
  const into = rows.reduce((sum, { txn }) => sum + (txn.amountCents > 0 ? txn.amountCents : 0), 0);

  const href = (changes: Record<string, string | number | null>) => {
    const next = new URLSearchParams();
    const merged = { q: search || null, dir: direction === "all" ? null : direction, line: line || null, page: null, ...changes };
    for (const [key, value] of Object.entries(merged)) if (value !== null && value !== "") next.set(key, String(value));
    const text = next.toString();
    return `/t/${slug}/ledger${text ? `?${text}` : ""}`;
  };

  return (
    <>
      <PageHeader title="Ledger" />

      <form className={styles.filters} action={`/t/${slug}/ledger`}>
        <input type="search" name="q" defaultValue={search} placeholder="Search" aria-label="Search" />
        <select name="dir" defaultValue={direction} aria-label="Direction">
          <option value="all">In and out</option>
          <option value="out">Money out</option>
          <option value="in">Money in</option>
        </select>
        <select name="line" defaultValue={line} aria-label="Budget line">
          <option value="">Any line</option>
          <option value="none">Uncategorized</option>
          {options.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </select>
        <button type="submit" className={buttonClass({ size: "md" })}>
          Filter
        </button>
      </form>

      <Panel title={`${rows.length.toLocaleString("en-US")} transactions`} hint={`${formatCents(out, { whole: true })} out · ${formatCents(into, { whole: true })} in`}>
        {visible.length === 0 ? (
          <EmptyState title={overview.transactionList.length ? "No matches" : "No transactions yet"}>
            {overview.transactionList.length ? undefined : "Sync from the overview."}
          </EmptyState>
        ) : (
          <Table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Memo</th>
                <th>Line</th>
                <th className={numClass}>Amount</th>
              </tr>
            </thead>
            <tbody>
              {visible.map(({ txn, ruleCategory }) => (
                <tr key={txn.id}>
                  <td className={styles.date}>{shortDate.format(new Date(`${txn.date}T00:00:00Z`))}</td>
                  <td className={styles.memo}>
                    <span className={styles.memoText}>{txn.memo || <em>No memo</em>}</span>
                    <span className={styles.memoMeta}>
                      {memoMatches(txn.memo, incomePatterns) && txn.amountCents > 0 && <Chip tone="ok">HQ payout</Chip>}
                      {memoMatches(txn.memo, finePatterns) && txn.amountCents < 0 && <Chip tone="danger">Fine</Chip>}
                      {txn.pending && <Chip tone="warn" dashed>Pending</Chip>}
                      {txn.type && <span>{txn.type.replaceAll("_", " ")}</span>}
                      {txn.userName && <span>· {txn.userName}</span>}
                    </span>
                  </td>
                  <td className={styles.lineCell}>
                    {txn.amountCents < 0 ? (
                      <CategorySelect
                        trackerId={tracker.id}
                        transactionId={txn.id}
                        value={txn.categoryId}
                        ruleName={ruleCategory ? (categoryById.get(ruleCategory)?.name ?? null) : null}
                        options={options}
                      />
                    ) : (
                      <span className={styles.muted}>—</span>
                    )}
                  </td>
                  <td className={`${numClass} ${txn.amountCents > 0 ? styles.in : ""}`}>{formatCents(txn.amountCents, { signed: true })}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
        {pageCount > 1 && (
          <nav className={styles.pager} aria-label="Pages">
            {page > 1 ? (
              <Link className={buttonClass({ size: "sm" })} href={href({ page: page - 1 })}>
                ← Newer
              </Link>
            ) : (
              <span />
            )}
            <span className={styles.muted}>
              Page {page} of {pageCount}
            </span>
            {page < pageCount ? (
              <Link className={buttonClass({ size: "sm" })} href={href({ page: page + 1 })}>
                Older →
              </Link>
            ) : (
              <span />
            )}
          </nav>
        )}
      </Panel>
    </>
  );
}
