import type { Metadata } from "next";
import { categorize } from "@/lib/budget";
import { formatCents } from "@/lib/money";
import { getOverview } from "@/lib/overview";
import { getTrackerOr404 } from "@/lib/trackers";
import { colorVar, type Tone } from "@/components/ui/Chip";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { numClass, Table } from "@/components/ui/Table";
import { BudgetMeter } from "@/components/app/BudgetMeter";
import { CategoryRowActions } from "@/components/budget/CategoryRowActions";
import { DeleteRuleButton } from "@/components/budget/DeleteRuleButton";
import { NewCategoryButton } from "@/components/budget/NewCategoryButton";
import { RuleForm } from "@/components/budget/RuleForm";
import overviewStyles from "@/components/app/overview.module.css";
import styles from "@/components/budget/budget.module.css";

export const metadata: Metadata = { title: "Budget" };

// Navigating between tracker pages keeps the current page on screen until the next one is ready,
// instead of flashing a skeleton. That is a blocking navigation on purpose, so skip the instant check.
export const instant = false;

export default function BudgetPage({ params }: PageProps<"/t/[slug]/budget">) {
  return <Budget params={params} />;
}

async function Budget({ params }: { params: PageProps<"/t/[slug]/budget">["params"] }) {
  const { slug } = await params;
  const { tracker } = await getTrackerOr404(slug);
  const overview = await getOverview(tracker);
  const rollupById = new Map(overview.rollups.map((row) => [row.categoryId, row]));
  const categoryById = new Map(overview.categoryList.map((category) => [category.id, category]));
  const options = overview.categoryList.map((category) => ({ id: category.id, name: category.name }));
  const unbudgetedPeak = Math.max(0, ...overview.rollups.filter((row) => !row.allocatedCents).map((row) => row.spentCents + row.openCents));
  const allocated = overview.categoryList.reduce((sum, category) => sum + category.allocatedCents, 0);

  const matches = new Map<string, number>();
  for (const txn of overview.transactionList) {
    if (txn.amountCents >= 0 || txn.categoryId) continue;
    const index = overview.ruleList.findIndex((rule) => categorize({ ...txn, categoryId: null }, [rule]) !== null);
    if (index >= 0) matches.set(overview.ruleList[index].id, (matches.get(overview.ruleList[index].id) ?? 0) + 1);
  }

  return (
    <>
      <PageHeader
        title="Budget"
        actions={<NewCategoryButton trackerId={tracker.id} />}
      />
      <div className="stack">
        <Panel
          title="Lines"
          hint={allocated ? `${formatCents(allocated, { whole: true })} of ${formatCents(tracker.balanceCents, { whole: true })}` : undefined}
        >
          {overview.categoryList.length === 0 ? (
            <EmptyState title="No budget lines" />
          ) : (
            <Table>
              <thead>
                <tr>
                  <th>Line</th>
                  <th className={numClass}>Budget</th>
                  <th className={numClass}>Spent + promised</th>
                  <th>
                    <span className="sr-only">Progress</span>
                  </th>
                  <th>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {overview.categoryList.map((category) => {
                  const row = rollupById.get(category.id);
                  return (
                    <tr key={category.id}>
                      <td>
                        <span className={overviewStyles.lineName}>
                          <span className={overviewStyles.lineSwatch} style={{ background: colorVar(category.color as Tone) }} aria-hidden />
                          {category.name}
                        </span>
                      </td>
                      <td className={numClass}>{category.allocatedCents ? formatCents(category.allocatedCents, { whole: true }) : "—"}</td>
                      <td className={numClass}>{formatCents((row?.spentCents ?? 0) + (row?.openCents ?? 0), { whole: true })}</td>
                      <td className={overviewStyles.meterCell}>
                        <BudgetMeter spentCents={row?.spentCents ?? 0} openCents={row?.openCents ?? 0} allocatedCents={category.allocatedCents} color={category.color} fallbackScaleCents={unbudgetedPeak} />
                      </td>
                      <td>
                        <CategoryRowActions trackerId={tracker.id} category={category} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          )}
        </Panel>

        <section id="rules">
          <Panel title="Rules" hint="First match wins. Tip: you can also make rules straight from the ledger.">
            {options.length ? (
              <RuleForm trackerId={tracker.id} categories={options} />
            ) : (
              <p className={styles.hint}>Add a budget line first.</p>
            )}
            {overview.ruleList.length > 0 && (
              <ul className={styles.rules} role="list">
                {overview.ruleList.map((rule) => (
                  <li key={rule.id} className={styles.rule}>
                    <span>{rule.field === "memo" ? "Memo contains" : "Type is"}</span>
                    <code>{rule.pattern}</code>
                    <span>→ {categoryById.get(rule.categoryId)?.name ?? "deleted line"}</span>
                    <span className={styles.ruleCount}>
                      {matches.get(rule.id) ?? 0} transaction{matches.get(rule.id) === 1 ? "" : "s"}
                    </span>
                    <DeleteRuleButton trackerId={tracker.id} ruleId={rule.id} />
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </section>
      </div>
    </>
  );
}
