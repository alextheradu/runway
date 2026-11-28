import type { Category, Commitment, Transaction } from "@/lib/db";
import { commitmentTotal } from "@/lib/budget";
import { kindLabels, statusLabels } from "@/lib/colors";
import { formatCents } from "@/lib/money";
import { Chip, type Tone } from "@/components/ui/Chip";
import { CommitmentActions } from "./CommitmentActions";
import styles from "./commitments.module.css";

const statusTone: Record<Commitment["status"], Tone> = {
  planned: "yellow",
  committed: "orange",
  paid: "ok",
  cancelled: "neutral",
};

const monthDay = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

export function CommitmentList({
  trackerId,
  items,
  categories,
  suggestions,
  today,
  compact,
}: {
  trackerId: string;
  items: Commitment[];
  categories: Category[];
  suggestions: Map<string, Transaction | { id: string; memo: string; date: string; amountCents: number }>;
  today: string;
  compact?: boolean;
}) {
  const byId = new Map(categories.map((category) => [category.id, category]));
  const options = categories.map((category) => ({ id: category.id, name: category.name }));
  return (
    <ul className={styles.list} role="list">
      {items.map((item) => {
        const category = item.categoryId ? byId.get(item.categoryId) : undefined;
        const closed = item.status === "paid" || item.status === "cancelled";
        const overdue = !closed && item.dueOn && item.dueOn < today;
        const suggestion = suggestions.get(item.id);
        return (
          <li key={item.id} className={styles.item} data-closed={closed || undefined}>
            <div className={styles.itemMain}>
              <span className={styles.itemTitle}>{item.title}</span>
              <span className={styles.itemMeta}>
                <Chip tone={statusTone[item.status]} dot dashed={item.status === "planned"}>
                  {statusLabels[item.status]}
                </Chip>
                <span>{kindLabels[item.kind]}</span>
                {category && <span>· {category.name}</span>}
                {item.dueOn && (
                  <span className={overdue ? styles.overdue : undefined}>
                    · {overdue ? "overdue, was due" : "due"} {monthDay.format(new Date(`${item.dueOn}T00:00:00Z`))}
                  </span>
                )}
              </span>
            </div>
            <div className={styles.itemAmount}>
              {formatCents(commitmentTotal(item))}
              {item.quantity > 1 && (
                <small>
                  {item.quantity} × {formatCents(item.unitCents)}
                </small>
              )}
            </div>
            {!compact && (
              <div className={styles.itemActions}>
                <CommitmentActions
                  trackerId={trackerId}
                  commitment={item}
                  categories={options}
                  suggestion={suggestion ? { id: suggestion.id, memo: suggestion.memo, date: suggestion.date, amountCents: suggestion.amountCents } : undefined}
                />
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
