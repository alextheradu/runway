import type { CategoryRollup } from "@/lib/budget";
import type { Category } from "@/lib/db";
import { formatCents } from "@/lib/money";
import { colorVar, type Tone } from "@/components/ui/Chip";
import { numClass, Table } from "@/components/ui/Table";
import { BudgetMeter } from "./BudgetMeter";
import styles from "./overview.module.css";

export function BudgetLinesTable({ rollups, categories }: { rollups: CategoryRollup[]; categories: Category[] }) {
  const byId = new Map(categories.map((category) => [category.id, category]));
  const unbudgetedPeak = Math.max(0, ...rollups.filter((row) => !row.allocatedCents).map((row) => row.spentCents + row.openCents));
  return (
    <Table>
      <thead>
        <tr>
          <th>Line</th>
          <th className={numClass}>Used</th>
          <th className={numClass}>Budget</th>
          <th>
            <span className="sr-only">Progress</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {rollups.map((row) => {
          const category = row.categoryId ? byId.get(row.categoryId) : undefined;
          const color = category?.color ?? "slate";
          const used = row.spentCents + row.openCents;
          const overBudget = row.allocatedCents > 0 && used > row.allocatedCents;
          return (
            <tr key={row.categoryId ?? "none"}>
              <td>
                <span className={styles.lineName}>
                  <span className={styles.lineSwatch} style={{ background: colorVar(color as Tone) }} aria-hidden />
                  {category?.name ?? <span className={styles.muted}>Other</span>}
                </span>
              </td>
              <td className={`${numClass} ${overBudget ? styles.over : ""}`}>{formatCents(used, { whole: true })}</td>
              <td className={`${numClass} ${styles.muted}`}>{row.allocatedCents ? formatCents(row.allocatedCents, { whole: true }) : "—"}</td>
              <td className={styles.meterCell}>
                <BudgetMeter spentCents={row.spentCents} openCents={row.openCents} allocatedCents={row.allocatedCents} color={color} fallbackScaleCents={unbudgetedPeak} />
              </td>
            </tr>
          );
        })}
      </tbody>
    </Table>
  );
}
