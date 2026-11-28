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

export type BudgetCommitment = {
  id: string;
  categoryId: string | null;
  status: "planned" | "committed" | "paid" | "cancelled";
  quantity: number;
  unitCents: number;
  createdAt: Date;
  hcbTransactionId: string | null;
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
  const committedCents = sum(open.filter((item) => item.status === "committed").map(commitmentTotal));
  const plannedCents = sum(open.filter((item) => item.status === "planned").map(commitmentTotal));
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
  tracker: Pick<BudgetTracker, "startsOn" | "countPlanned">,
  categoryList: BudgetCategory[],
  rules: BudgetRule[],
  commitments: BudgetCommitment[],
  transactions: BudgetTransaction[],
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
  for (const txn of transactions) {
    if (txn.amountCents >= 0) continue;
    if (tracker.startsOn && txn.date < tracker.startsOn) continue;
    row(bucket(categorize(txn, rules))).spentCents -= txn.amountCents;
  }
  for (const commitment of commitments) {
    if (!isOpen(commitment)) continue;
    if (commitment.status === "planned" && !tracker.countPlanned) continue;
    row(bucket(commitment.categoryId)).openCents += commitmentTotal(commitment);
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
    if (!isOpen(commitment)) continue;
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
