import { formatCents } from "@/lib/money";
import { colorVar, type Tone } from "@/components/ui/Chip";
import styles from "./charts.module.css";

export function BudgetMeter({
  spentCents,
  openCents,
  allocatedCents,
  color,
  fallbackScaleCents = 0,
}: {
  spentCents: number;
  openCents: number;
  allocatedCents: number;
  color: string;
  fallbackScaleCents?: number;
}) {
  const used = spentCents + openCents;
  const scale = Math.max(allocatedCents || fallbackScaleCents, used, 1);
  const over = allocatedCents > 0 && used > allocatedCents;
  return (
    <div
      className={styles.meter}
      data-over={over || undefined}
      style={{ "--tone": colorVar(color as Tone) } as React.CSSProperties}
      role="img"
      aria-label={`${formatCents(spentCents)} spent and ${formatCents(openCents)} open of ${allocatedCents ? formatCents(allocatedCents) : "no budget"}`}
    >
      {spentCents > 0 && <span className={styles.meterSpent} style={{ width: `${(spentCents / scale) * 100}%` }} />}
      {openCents > 0 && <span className={styles.meterOpen} style={{ width: `${(openCents / scale) * 100}%` }} />}
    </div>
  );
}
