import { unitsToCents } from "./money";

export type BudgetTracker = {
  balanceCents: number;
  reserveCents: number;
  countPlanned: boolean;
  outstandingUnits: number;
  unitValueMicros: number;
  startsOn: string | null;
  endsOn: string | null;
};

export type Repeat = "daily" | "weekly" | "monthly" | "yearly";

export type BudgetCommitment = {
  id: string;
  categoryId: string | null;
  status: "planned" | "committed" | "paid" | "cancelled";
  quantity: number;
  unitCents: number;
  createdAt: Date;
  closedAt?: Date | null;
  hcbTransactionId: string | null;
  dueOn?: string | null;
  repeats?: Repeat | null;
  endsOn?: string | null;
  refundCents?: number | null;
  refundedAt?: Date | null;
  refundTransactionId?: string | null;
};

export type BudgetTransaction = {
  id: string;
  amountCents: number;
  memo: string;
  date: string;
  type: string | null;
  categoryId: string | null;
};

export type BudgetRule = { categoryId: string; field: "memo" | "type"; pattern: string };
export type BudgetCategory = { id: string; allocatedCents: number };

export type Health = "healthy" | "tight" | "over";

export const commitmentTotal = (commitment: Pick<BudgetCommitment, "quantity" | "unitCents">) =>
  commitment.quantity * commitment.unitCents;

export const isOpen = (commitment: Pick<BudgetCommitment, "status">) =>
  commitment.status === "planned" || commitment.status === "committed";

const dayMs = 86_400_000;
const toDay = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
export const daysBetween = (fromIso: string, toIso: string) => Math.round((toDay(toIso) - toDay(fromIso)) / dayMs);
export const addDays = (iso: string, days: number) => new Date(toDay(iso) + days * dayMs).toISOString().slice(0, 10);
const isoOf = (date: Date) => date.toISOString().slice(0, 10);

/** The nth charge of a repeating item, counting the first charge as 0. Monthly charges on the 31st land on the last day of shorter months. */
export function nthCharge(startIso: string, repeats: Repeat, n: number) {
  if (repeats === "daily") return addDays(startIso, n);
  if (repeats === "weekly") return addDays(startIso, n * 7);
  const [year, month, day] = startIso.split("-").map(Number);
  const months = repeats === "monthly" ? n : n * 12;
  const target = new Date(Date.UTC(year, month - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, lastDay));
  return isoOf(target);
}

/** Index of the first charge on or after `fromIso`. */
function firstChargeIndex(startIso: string, repeats: Repeat, fromIso: string) {
  if (fromIso <= startIso) return 0;
  const days = daysBetween(startIso, fromIso);
  if (repeats === "daily") return days;
  if (repeats === "weekly") return Math.ceil(days / 7);
  const [y1, m1] = startIso.split("-").map(Number);
  const [y2, m2] = fromIso.split("-").map(Number);
  const months = (y2 - y1) * 12 + (m2 - m1);
  let n = Math.max(0, (repeats === "monthly" ? months : Math.floor(months / 12)) - 1);
  while (nthCharge(startIso, repeats, n) < fromIso) n++;
  return n;
}

export const chargeStart = (commitment: Pick<BudgetCommitment, "dueOn" | "createdAt">) =>
  commitment.dueOn ?? isoOf(commitment.createdAt);

/** When a repeating item stops: its own end date, else the day it was stopped, else the program end. */
function chargeEnd(commitment: BudgetCommitment, programEnd: string | null) {
  const stopped = commitment.status === "cancelled" && commitment.closedAt ? isoOf(commitment.closedAt) : null;
  const ends = [commitment.endsOn ?? programEnd, stopped].filter((value): value is string => !!value);
  return ends.length ? ends.sort()[0] : null;
}

/** The next charge on or after today, or null when the item has run out. */
export function nextCharge(commitment: BudgetCommitment, today: string, programEnd: string | null = null) {
  if (!commitment.repeats) return commitment.dueOn ?? null;
  const start = chargeStart(commitment);
  const next = nthCharge(start, commitment.repeats, firstChargeIndex(start, commitment.repeats, today));
  const end = chargeEnd(commitment, programEnd);
  return end && next > end ? null : next;
}

/** Charges still to come, today included. `null` means it never ends. */
export function chargesLeft(commitment: BudgetCommitment, today: string, programEnd: string | null = null) {
  if (!commitment.repeats) return isOpen(commitment) ? 1 : 0;
  const end = chargeEnd(commitment, programEnd);
  if (!end) return null;
  const start = chargeStart(commitment);
  const first = firstChargeIndex(start, commitment.repeats, today);
  if (nthCharge(start, commitment.repeats, first) > end) return 0;
  return firstChargeIndex(start, commitment.repeats, addDays(end, 1)) - first;
}

/**
 * Money this item still holds back. One-off items hold their full total until paid. Repeating
 * items hold every charge left through their end date (or the program end); with no end at all
 * they hold just the next charge.
 */
export function commitmentHeld(commitment: BudgetCommitment, today: string, programEnd: string | null = null) {
  if (!isOpen(commitment)) return 0;
  if (!commitment.repeats) return commitmentTotal(commitment);
  const left = chargesLeft(commitment, today, programEnd);
  return commitmentTotal(commitment) * (left ?? 1);
}

/** Still something to act on: open, and (for repeating items) not past its last charge. */
export const isLive = (commitment: BudgetCommitment, today: string, programEnd: string | null = null) =>
  isOpen(commitment) && (!commitment.repeats || nextCharge(commitment, today, programEnd) !== null);

/** Paid, with money still to come back. (Before it's paid the refund isn't owed yet.) */
export const refundDue = (commitment: Pick<BudgetCommitment, "status" | "refundCents" | "refundedAt" | "repeats">) =>
  !commitment.repeats && !!commitment.refundCents && !commitment.refundedAt && commitment.status === "paid";

export function categorize(transaction: BudgetTransaction, rules: BudgetRule[]): string | null {
  if (transaction.categoryId) return transaction.categoryId;
  const memo = transaction.memo.toLowerCase();
  for (const rule of rules) {
    const pattern = rule.pattern.trim().toLowerCase();
    if (!pattern) continue;
    if (rule.field === "memo" && memo.includes(pattern)) return rule.categoryId;
    if (rule.field === "type" && (transaction.type ?? "").toLowerCase() === pattern) return rule.categoryId;
  }
  return null;
}

export type Summary = {
  balanceCents: number;
  committedCents: number;
  plannedCents: number;
  liabilityCents: number;
  reserveCents: number;
  finesPendingCents: number;
  heldCents: number;
  freeCents: number;
  refundsDueCents: number;
  health: Health;
  burn30Cents: number;
  runwayDays: number | null;
  projectedAtEndCents: number | null;
  daysLeft: number | null;
};

export function summarize(
  tracker: BudgetTracker,
  commitments: BudgetCommitment[],
  transactions: BudgetTransaction[],
  today: string,
  { finesPendingCents = 0 }: { finesPendingCents?: number } = {},
): Summary {
  const open = commitments.filter(isOpen);
  const held = (item: BudgetCommitment) => commitmentHeld(item, today, tracker.endsOn);
  const committedCents = sum(open.filter((item) => item.status === "committed").map(held));
  const plannedCents = sum(open.filter((item) => item.status === "planned").map(held));
  const refundsDueCents = sum(commitments.filter(refundDue).map((item) => item.refundCents ?? 0));
  const liabilityCents = unitsToCents(tracker.outstandingUnits, tracker.unitValueMicros);
  const heldCents =
    committedCents + (tracker.countPlanned ? plannedCents : 0) + liabilityCents + finesPendingCents + tracker.reserveCents;
  const freeCents = tracker.balanceCents - heldCents;

  const since = addDays(today, -30);
  const burn30Cents = -sum(
    transactions.filter((txn) => txn.amountCents < 0 && txn.date > since && txn.date <= today).map((txn) => txn.amountCents),
  );
  const dailyBurn = burn30Cents / 30;

  const runwayDays = freeCents > 0 && dailyBurn > 0 ? Math.floor(freeCents / dailyBurn) : null;
  const daysLeft = tracker.endsOn ? daysBetween(today, tracker.endsOn) : null;
  const projectedAtEndCents = daysLeft !== null && daysLeft > 0 ? Math.round(freeCents - dailyBurn * daysLeft) : null;

  let health: Health = "healthy";
  if (freeCents < 0) health = "over";
  else if (
    freeCents < Math.max(burn30Cents, tracker.balanceCents * 0.1) ||
    (projectedAtEndCents !== null && projectedAtEndCents < 0)
  )
    health = "tight";

  return {
    balanceCents: tracker.balanceCents,
    committedCents,
    plannedCents,
    liabilityCents,
    reserveCents: tracker.reserveCents,
    finesPendingCents,
    heldCents,
    freeCents,
    refundsDueCents,
    health,
    burn30Cents,
    runwayDays,
    projectedAtEndCents,
    daysLeft,
  };
}

export type CategoryRollup = {
  categoryId: string | null;
  allocatedCents: number;
  spentCents: number;
  openCents: number;
  remainingCents: number;
};

export function rollupCategories(
  tracker: Pick<BudgetTracker, "startsOn" | "endsOn" | "countPlanned">,
  categoryList: BudgetCategory[],
  rules: BudgetRule[],
  commitments: BudgetCommitment[],
  transactions: BudgetTransaction[],
  today: string,
): CategoryRollup[] {
  const rows = new Map<string | null, CategoryRollup>();
  const row = (categoryId: string | null) => {
    let existing = rows.get(categoryId);
    if (!existing) {
      existing = { categoryId, allocatedCents: 0, spentCents: 0, openCents: 0, remainingCents: 0 };
      rows.set(categoryId, existing);
    }
    return existing;
  };
  const known = new Set(categoryList.map((category) => category.id));
  const bucket = (categoryId: string | null) => (categoryId && known.has(categoryId) ? categoryId : null);

  for (const category of categoryList) row(category.id).allocatedCents = category.allocatedCents;
  const refunds = new Map(
    commitments.filter((item) => item.refundTransactionId).map((item) => [item.refundTransactionId!, item.categoryId]),
  );
  for (const txn of transactions) {
    if (tracker.startsOn && txn.date < tracker.startsOn) continue;
    if (txn.amountCents < 0) row(bucket(categorize(txn, rules))).spentCents -= txn.amountCents;
    else if (refunds.has(txn.id)) row(bucket(refunds.get(txn.id) ?? categorize(txn, rules))).spentCents -= txn.amountCents;
  }
  for (const commitment of commitments) {
    if (!isOpen(commitment)) continue;
    if (commitment.status === "planned" && !tracker.countPlanned) continue;
    row(bucket(commitment.categoryId)).openCents += commitmentHeld(commitment, today, tracker.endsOn ?? null);
  }

  const ordered = [...categoryList.map((category) => row(category.id))];
  const uncategorized = rows.get(null);
  if (uncategorized && (uncategorized.spentCents || uncategorized.openCents)) ordered.push(uncategorized);
  for (const item of ordered) item.remainingCents = item.allocatedCents - item.spentCents - item.openCents;
  return ordered;
}

export function suggestPayments(commitments: BudgetCommitment[], transactions: BudgetTransaction[]) {
  const linked = new Set(commitments.map((item) => item.hcbTransactionId).filter(Boolean));
  const used = new Set<string>();
  const suggestions = new Map<string, BudgetTransaction>();
  const oldestFirst = [...transactions].sort((a, b) => a.date.localeCompare(b.date));

  for (const commitment of [...commitments].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())) {
    if (!isOpen(commitment) || commitment.repeats) continue;
    const total = commitmentTotal(commitment);
    const loggedOn = addDays(commitment.createdAt.toISOString().slice(0, 10), -1);
    const match = oldestFirst.find(
      (txn) => txn.amountCents === -total && txn.date >= loggedOn && !linked.has(txn.id) && !used.has(txn.id),
    );
    if (match) {
      used.add(match.id);
      suggestions.set(commitment.id, match);
    }
  }
  return suggestions;
}

/** Pair each refund still due with an incoming HCB transaction for the same amount, after the purchase. */
export function suggestRefunds(commitments: BudgetCommitment[], transactions: BudgetTransaction[]) {
  const linked = new Set(commitments.map((item) => item.refundTransactionId).filter(Boolean));
  const used = new Set<string>();
  const suggestions = new Map<string, BudgetTransaction>();
  const oldestFirst = [...transactions].sort((a, b) => a.date.localeCompare(b.date));

  for (const commitment of [...commitments].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())) {
    if (!refundDue(commitment)) continue;
    const since = addDays(isoOf(commitment.closedAt ?? commitment.createdAt), -1);
    const match = oldestFirst.find(
      (txn) => txn.amountCents === commitment.refundCents && txn.date >= since && !linked.has(txn.id) && !used.has(txn.id),
    );
    if (match) {
      used.add(match.id);
      suggestions.set(commitment.id, match);
    }
  }
  return suggestions;
}

export function weeklySpend(transactions: BudgetTransaction[], today: string, weeks: number) {
  const todayMs = toDay(today);
  const weekday = (new Date(todayMs).getUTCDay() + 6) % 7;
  const thisMonday = todayMs - weekday * dayMs;
  const buckets = Array.from({ length: weeks }, (_, index) => ({
    weekStart: new Date(thisMonday - (weeks - 1 - index) * 7 * dayMs).toISOString().slice(0, 10),
    outCents: 0,
    inCents: 0,
  }));
  const firstMs = toDay(buckets[0].weekStart);
  for (const txn of transactions) {
    const ms = toDay(txn.date);
    if (ms < firstMs || ms > todayMs) continue;
    const bucket = buckets[Math.floor((ms - firstMs) / (7 * dayMs))];
    if (!bucket) continue;
    if (txn.amountCents < 0) bucket.outCents -= txn.amountCents;
    else bucket.inCents += txn.amountCents;
  }
  return buckets;
}

function sum(values: number[]) {
  let total = 0;
  for (const value of values) total += value;
  return total;
}
