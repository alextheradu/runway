import type { Summary } from "@/lib/budget";
import { formatCents } from "@/lib/money";
import styles from "./charts.module.css";

type Part = { key: string; label: string; cents: number; className: string };

export function RunwayBar({ summary, currencyName, countPlanned }: { summary: Summary; currencyName: string | null; countPlanned: boolean }) {
  const parts: Part[] = [
    { key: "committed", label: "Committed", cents: summary.committedCents, className: styles.committed },
    ...(countPlanned ? [{ key: "planned", label: "Planned", cents: summary.plannedCents, className: styles.planned }] : []),
    { key: "currency", label: currencyName ? capitalize(currencyName) : "Currency", cents: summary.liabilityCents, className: styles.currency },
    { key: "reserve", label: "Reserve", cents: summary.reserveCents, className: styles.reserve },
    { key: "fines", label: "Fines due", cents: summary.finesPendingCents, className: styles.fines },
    { key: "free", label: "Free", cents: Math.max(summary.freeCents, 0), className: styles.free },
  ];

  const balance = Math.max(summary.balanceCents, 0);
  const scale = Math.max(balance, summary.heldCents, 1);
  const over = summary.freeCents < 0;
  const balancePercent = (balance / scale) * 100;
  const visible = parts.filter((part) => part.cents > 0);
  const legend = parts.filter((part) => part.cents > 0 || part.key === "free" || part.key === "committed");

  return (
    <div className={styles.runway}>
      <div
        className={styles.bar}
        role="img"
        aria-label={`HCB balance ${formatCents(summary.balanceCents)}: ${visible.map((part) => `${part.label} ${formatCents(part.cents)}`).join(", ")}${over ? `. Over by ${formatCents(-summary.freeCents)}` : ""}`}
      >
        {visible.map((part) => (
          <span
            key={part.key}
            className={`${styles.part} ${part.className}`}
            style={{ flexGrow: part.cents }}
            title={`${part.label}: ${formatCents(part.cents)}`}
          />
        ))}
        {!visible.length && <span className={`${styles.part} ${styles.empty}`} style={{ flexGrow: 1 }} />}
        {over && (
          <>
            <span className={styles.overhang} style={{ left: `${balancePercent}%` }} title={`Over by ${formatCents(-summary.freeCents)}`} />
            <span className={styles.balanceLine} style={{ left: `${balancePercent}%` }}>
              <span className={styles.balanceLabel}>balance</span>
            </span>
          </>
        )}
      </div>

      <dl className={styles.legend}>
        {legend.map((part) => (
          <div key={part.key} className={styles.legendItem}>
            <dt>
              <span className={`${styles.swatch} ${part.className}`} aria-hidden />
              {part.label}
            </dt>
            <dd className={styles.legendValue}>{formatCents(part.cents, { whole: true })}</dd>
          </div>
        ))}
        {over && (
          <div className={styles.legendItem}>
            <dt>
              <span className={`${styles.swatch} ${styles.overSwatch}`} aria-hidden />
              Over
            </dt>
            <dd className={`${styles.legendValue} ${styles.danger}`}>{formatCents(-summary.freeCents, { whole: true })}</dd>
          </div>
        )}
      </dl>
    </div>
  );
}

const capitalize = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);
