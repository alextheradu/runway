import { formatCents } from "@/lib/money";
import styles from "./charts.module.css";

const monthDay = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const label = (iso: string) => monthDay.format(new Date(`${iso}T00:00:00Z`));

export function SpendChart({ weeks }: { weeks: { weekStart: string; outCents: number; inCents: number }[] }) {
  const peak = Math.max(...weeks.map((week) => week.outCents), 1);
  const total = weeks.reduce((sum, week) => sum + week.outCents, 0);
  return (
    <figure className={styles.spend}>
      <div className={styles.spendPlot}>
        <span className={styles.spendTick}>{formatCents(peak, { whole: true })}</span>
        {weeks.map((week, index) => {
          const current = index === weeks.length - 1;
          return (
            <div key={week.weekStart} className={styles.spendColumn} tabIndex={0} aria-label={`Week of ${label(week.weekStart)}: ${formatCents(week.outCents)} out`}>
              <span
                className={styles.spendBar}
                data-current={current || undefined}
                style={{ height: `${week.outCents ? Math.max((week.outCents / peak) * 100, 2) : 0}%` }}
              />
              <span className={styles.tooltip} role="tooltip">
                <strong>Week of {label(week.weekStart)}</strong>
                <span>{formatCents(week.outCents)} out</span>
                {week.inCents > 0 && <span>{formatCents(week.inCents)} in</span>}
              </span>
            </div>
          );
        })}
      </div>
      <div className={styles.spendAxis} aria-hidden>
        <span>{label(weeks[0].weekStart)}</span>
        <span>this week</span>
      </div>
      <figcaption className="sr-only">
        Weekly money out over the last {weeks.length} weeks, {formatCents(total)} in total.
      </figcaption>
    </figure>
  );
}
