import Link from "next/link";
import type { Summary } from "@/lib/budget";
import { formatCents, formatNumber } from "@/lib/money";
import styles from "./breakdown.module.css";

type Row = { label: string; cents: number; sign: "+" | "−"; body: string; muted?: boolean; href?: string };

/** Shows the sum behind "Free to spend", one line per thing held back, each with what it means. */
export function FreeBreakdown({
  summary,
  base,
  currencyName,
  countPlanned,
}: {
  summary: Summary;
  base: string;
  currencyName: string | null;
  countPlanned: boolean;
}) {
  const rows: Row[] = [
    { label: "On HCB", cents: summary.balanceCents, sign: "+", body: "What's in the HCB account right now." },
    {
      label: "Committed",
      cents: summary.committedCents,
      sign: "−",
      body: "Promised and not paid yet, like a shop order you've agreed to.",
      href: `${base}/commitments`,
    },
  ];
  if (summary.plannedCents > 0 || countPlanned)
    rows.push({
      label: "Planned",
      cents: summary.plannedCents,
      sign: "−",
      body: countPlanned ? "Might happen. Held back to be safe; you can turn that off in settings." : "Might happen. Not held back, because settings say so.",
      muted: !countPlanned,
      href: `${base}/commitments`,
    });
  if (summary.liabilityCents > 0 || currencyName)
    rows.push({
      label: currencyName ? `Unspent ${currencyName}` : "Unspent currency",
      cents: summary.liabilityCents,
      sign: "−",
      body: "Currency people hold can still be spent in the shop, so it's money you owe.",
      href: `${base}/settings#currency`,
    });
  if (summary.reserveCents > 0)
    rows.push({ label: "Reserve", cents: summary.reserveCents, sign: "−", body: "Kept aside on purpose, set in settings.", href: `${base}/settings#general` });
  if (summary.finesPendingCents > 0)
    rows.push({ label: "Fines due", cents: summary.finesPendingCents, sign: "−", body: "Fines reported but not paid on HCB yet.", href: `${base}/projects` });
  if (summary.refundsDueCents > 0)
    rows.push({ label: "Refunds due", cents: summary.refundsDueCents, sign: "+", body: "Money coming back, so it isn't really spent.", href: `${base}/commitments` });

  const dailyBurn = Math.round(summary.burn30Cents / 30);

  return (
    <details className={styles.details}>
      <summary>How is this worked out?</summary>
      <table className={styles.table}>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label} data-muted={row.muted || undefined}>
              <th scope="row">
                {row.href ? <Link href={row.href}>{row.label}</Link> : row.label}
                <span>{row.body}</span>
              </th>
              <td>
                {row.muted ? "not counted" : `${row.sign} ${formatCents(row.cents)}`}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">Free to spend</th>
            <td data-over={summary.freeCents < 0 || undefined}>= {formatCents(summary.freeCents)}</td>
          </tr>
        </tfoot>
      </table>
      <p className={styles.note}>
        {summary.burn30Cents > 0 ? (
          <>
            You&apos;ve spent {formatCents(summary.burn30Cents, { whole: true })} in the last 30 days, about{" "}
            {formatCents(dailyBurn, { whole: true })} a day.
            {summary.runwayDays !== null && <> At that pace, free money lasts about {formatNumber(summary.runwayDays)} days.</>}
            {summary.projectedAtEndCents !== null && (
              <> By the program end you&apos;d have {formatCents(summary.projectedAtEndCents, { whole: true })} left.</>
            )}
          </>
        ) : (
          <>Nothing spent in the last 30 days, so there&apos;s no runway estimate yet.</>
        )}
      </p>
    </details>
  );
}
