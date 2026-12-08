import type { Category, Commitment, Transaction } from "@/lib/db";
import {
  chargesLeft,
  commitmentHeld,
  commitmentTotal,
  currentCharge,
  isLive,
  isOpen,
  nextCharge,
  refundDue,
  type PaymentOptions,
} from "@/lib/budget";
import { kindLabels, repeatLabels, repeatPer, statusLabels } from "@/lib/colors";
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
const dayLabel = (iso: string) => monthDay.format(new Date(`${iso}T00:00:00Z`));

type Match = { id: string; memo: string; date: string; amountCents: number };
const pick = (txn?: Match) => (txn ? { id: txn.id, memo: txn.memo, date: txn.date, amountCents: txn.amountCents } : undefined);

export function CommitmentList({
  trackerId,
  items,
  categories,
  suggestions,
  refundSuggestions,
  payments,
  today,
  programEnd,
  compact,
}: {
  trackerId: string;
  items: (Commitment & { paidCharges?: string[] })[];
  categories: Category[];
  suggestions: Map<string, Transaction | Match>;
  refundSuggestions?: Map<string, Transaction | Match>;
  payments?: Map<string, PaymentOptions<Transaction>>;
  today: string;
  programEnd: string | null;
  compact?: boolean;
}) {
  const byId = new Map(categories.map((category) => [category.id, category]));
  const options = categories.map((category) => ({ id: category.id, name: category.name }));
  return (
    <ul className={styles.list} role="list">
      {items.map((item) => {
        const category = item.categoryId ? byId.get(item.categoryId) : undefined;
        const ended = !!item.repeats && item.status !== "cancelled" && !isLive(item, today, programEnd);
        const closed = item.status === "paid" || item.status === "cancelled" || ended;
        const next = item.repeats ? nextCharge(item, today, programEnd) : null;
        const left = item.repeats ? chargesLeft(item, today, programEnd) : null;
        const overdue = !closed && !item.repeats && item.dueOn && item.dueOn < today;
        const refundOwed = refundDue(item);
        const charge = closed ? null : currentCharge(item, today, programEnd);
        const choices = payments?.get(item.id);
        const statusLabel = ended ? "Ended" : item.repeats && item.status === "cancelled" ? "Stopped" : statusLabels[item.status];
        return (
          <li key={item.id} className={styles.item} data-closed={(closed && !refundOwed) || undefined}>
            <div className={styles.itemMain}>
              <span className={styles.itemTitle}>{item.title}</span>
              <span className={styles.itemMeta}>
                <Chip tone={ended ? "neutral" : statusTone[item.status]} dot dashed={item.status === "planned"}>
                  {statusLabel}
                </Chip>
                {item.repeats && <Chip tone="blue">↻ {repeatLabels[item.repeats]}</Chip>}
                {charge &&
                  (charge.paid ? (
                    <Chip tone="ok">{dayLabel(charge.on)} paid</Chip>
                  ) : (
                    <Chip tone="warn" dashed>
                      {dayLabel(charge.on)} not charged yet
                    </Chip>
                  ))}
                {refundOwed && <Chip tone="cyan">Refund due {formatCents(item.refundCents ?? 0)}</Chip>}
                {isOpen(item) && !item.repeats && !!item.refundCents && (
                  <Chip tone="cyan" dashed>
                    {formatCents(item.refundCents)} comes back
                  </Chip>
                )}
                {item.refundCents && item.refundedAt && <Chip tone="ok">Refunded {formatCents(item.refundCents)}</Chip>}
                <span>{kindLabels[item.kind]}</span>
                {category && <span>· {category.name}</span>}
                {!item.repeats && item.dueOn && (
                  <span className={overdue ? styles.overdue : undefined}>
                    · {overdue ? "overdue, was due" : "due"} {dayLabel(item.dueOn)}
                  </span>
                )}
                {item.repeats && !closed && next && <span>· next {dayLabel(next)}</span>}
                {item.repeats && !closed && (item.endsOn ? <span>· until {dayLabel(item.endsOn)}</span> : !programEnd && <span>· no end date</span>)}
              </span>
            </div>
            <div className={styles.itemAmount}>
              {item.repeats ? (
                <>
                  <span>
                    {formatCents(commitmentTotal(item))}
                    <small className={styles.per}> / {repeatPer[item.repeats]}</small>
                  </span>
                  {!closed && (
                    <small>
                      {left === null
                        ? "holding next charge"
                        : `${formatCents(commitmentHeld(item, today, programEnd))} held · ${left} left`}
                    </small>
                  )}
                </>
              ) : (
                <>
                  {formatCents(commitmentTotal(item))}
                  {item.quantity > 1 && (
                    <small>
                      {item.quantity} × {formatCents(item.unitCents)}
                    </small>
                  )}
                </>
              )}
            </div>
            {!compact && (
              <div className={styles.itemActions}>
                <CommitmentActions
                  trackerId={trackerId}
                  commitment={item}
                  categories={options}
                  suggestion={pick(suggestions.get(item.id))}
                  refundSuggestion={pick(refundSuggestions?.get(item.id))}
                  payments={
                    choices && {
                      linked: choices.linked.map(({ payment, charge }) => ({ ...pick(payment)!, charge })),
                      candidates: choices.candidates.map((txn) => pick(txn)!),
                      suggestion: pick(choices.suggestion),
                    }
                  }
                />
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
