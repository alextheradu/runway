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
  /** Repeating only: memo of the payment last linked by hand, which later payments are matched against. */
  matchMemo?: string | null;
  /** Repeating only: charge dates a linked HCB payment covers. Filled in by `withPayments`. */
  paidCharges?: string[];
};

export type BudgetTransaction = {
  id: string;
  amountCents: number;
  memo: string;
  date: string;
  type: string | null;
  categoryId: string | null;
  refundCents?: number | null;
  refundTransactionId?: string | null;
  /** Outgoing only: the repeating commitment this paid one charge of. */
  commitmentId?: string | null;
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

/** The next charge on or after today that isn't paid yet, or null when the item has run out. */
export function nextCharge(commitment: BudgetCommitment, today: string, programEnd: string | null = null) {
  if (!commitment.repeats) return commitment.dueOn ?? null;
  const start = chargeStart(commitment);
  const paid = new Set(commitment.paidCharges);
  let index = firstChargeIndex(start, commitment.repeats, today);
  while (paid.has(nthCharge(start, commitment.repeats, index))) index++;
  const next = nthCharge(start, commitment.repeats, index);
  const end = chargeEnd(commitment, programEnd);
  return end && next > end ? null : next;
}

/** Unpaid charges still to come, today included. `null` means it never ends. */
export function chargesLeft(commitment: BudgetCommitment, today: string, programEnd: string | null = null) {
  if (!commitment.repeats) return isOpen(commitment) ? 1 : 0;
  const end = chargeEnd(commitment, programEnd);
  if (!end) return null;
  const start = chargeStart(commitment);
  const first = firstChargeIndex(start, commitment.repeats, today);
  if (nthCharge(start, commitment.repeats, first) > end) return 0;
  const paidAhead = new Set(commitment.paidCharges?.filter((charge) => charge >= today && charge <= end)).size;
  return Math.max(0, firstChargeIndex(start, commitment.repeats, addDays(end, 1)) - first - paidAhead);
}

/**
 * The charge a payment made on `dateIso` covers: whichever charge date is nearest (the earlier one
 * on a tie), since real charges land a little early or late.
 */
export function chargeFor(commitment: Pick<BudgetCommitment, "repeats" | "dueOn" | "createdAt">, dateIso: string) {
  if (!commitment.repeats) return null;
  const start = chargeStart(commitment);
  const index = firstChargeIndex(start, commitment.repeats, dateIso);
  const after = nthCharge(start, commitment.repeats, index);
  if (index === 0) return after;
  const before = nthCharge(start, commitment.repeats, index - 1);
  return daysBetween(before, dateIso) <= daysBetween(dateIso, after) ? before : after;
}

/** Fill in `paidCharges` on repeating items from the HCB payments linked to them. */
export function withPayments<T extends BudgetCommitment>(commitments: T[], transactions: BudgetTransaction[]) {
  const byId = new Map(commitments.map((item) => [item.id, item]));
  const paid = new Map<string, Set<string>>();
  for (const txn of transactions) {
    const commitment = txn.commitmentId && txn.amountCents < 0 ? byId.get(txn.commitmentId) : undefined;
    const charge = commitment && chargeFor(commitment, txn.date);
    if (!commitment || !charge) continue;
    if (!paid.has(commitment.id)) paid.set(commitment.id, new Set());
    paid.get(commitment.id)!.add(charge);
  }
  return commitments.map((item) => ({ ...item, paidCharges: [...(paid.get(item.id) ?? [])].sort() }));
}

/**
 * Where the charge that matters right now stands, for repeating items with payments linked: the
 * upcoming charge if it's already paid, else the latest one that has come due. Charges from before
 * the first linked payment aren't tracked.
 */
export function currentCharge(
  commitment: BudgetCommitment,
  today: string,
  programEnd: string | null = null,
): { on: string; paid: boolean } | null {
  const paid = commitment.paidCharges;
  if (!commitment.repeats || !paid?.length) return null;
  const start = chargeStart(commitment);
  const end = chargeEnd(commitment, programEnd);
  const index = firstChargeIndex(start, commitment.repeats, today);
  const upcoming = nthCharge(start, commitment.repeats, index);
  if (paid.includes(upcoming) && !(end && upcoming > end)) return { on: upcoming, paid: true };
  if (index === 0) return null;
  const latest = nthCharge(start, commitment.repeats, index - 1);
  if (end && latest > end) return null;
  if (paid.includes(latest)) return { on: latest, paid: true };
  return latest > paid.reduce((first, charge) => (charge < first ? charge : first)) ? { on: latest, paid: false } : null;
}

/** A charge that has come due without its payment showing up on HCB yet. */
export function overdueCharge(commitment: BudgetCommitment, today: string, programEnd: string | null = null) {
  if (!isOpen(commitment)) return null;
  const current = currentCharge(commitment, today, programEnd);
  return current && !current.paid ? current.on : null;
}

/**
 * Money this item still holds back. One-off items hold their full total until paid. Repeating
 * items hold every unpaid charge left through their end date (or the program end); with no end at
 * all they hold just the next charge. A charge that's due but hasn't hit HCB yet stays held.
 */
export function commitmentHeld(commitment: BudgetCommitment, today: string, programEnd: string | null = null) {
  if (!isOpen(commitment)) return 0;
  if (!commitment.repeats) return commitmentTotal(commitment);
  const left = chargesLeft(commitment, today, programEnd);
  const overdue = overdueCharge(commitment, today, programEnd) ? 1 : 0;
  return commitmentTotal(commitment) * ((left ?? 1) + overdue);
}

/** Still something to act on: open, and (for repeating items) not past its last charge. */
export const isLive = (commitment: BudgetCommitment, today: string, programEnd: string | null = null) =>
  isOpen(commitment) &&
  (!commitment.repeats ||
    nextCharge(commitment, today, programEnd) !== null ||
    overdueCharge(commitment, today, programEnd) !== null);

/** Paid, with money still to come back. (Before it's paid the refund isn't owed yet.) */
export const refundDue = (commitment: Pick<BudgetCommitment, "status" | "refundCents" | "refundedAt" | "repeats">) =>
  !commitment.repeats && !!commitment.refundCents && !commitment.refundedAt && commitment.status === "paid";

export type RefundLinks = {
  /** Outgoing id → cents coming back, whether it already landed or is still expected. */
  credit: Map<string, number>;
  /** Incoming ids already folded into the purchase they refunded. */
  merged: Set<string>;
  /** Outgoing id → the incoming transaction that refunded it. */
  landed: Map<string, BudgetTransaction>;
  /** Expected refunds that haven't landed yet. */
  dueCents: number;
};

/**
 * Refunds on HCB transactions. A purchase merged with the deposit that refunded it nets out (both
 * drop out of spend). A purchase still waiting on a refund counts only what won't come back.
 */
export function refundLinks(transactions: BudgetTransaction[]): RefundLinks {
  const byId = new Map(transactions.map((txn) => [txn.id, txn]));
  const links: RefundLinks = { credit: new Map(), merged: new Set(), landed: new Map(), dueCents: 0 };
  for (const txn of transactions) {
    if (txn.amountCents >= 0) continue;
    const refund = txn.refundTransactionId ? byId.get(txn.refundTransactionId) : undefined;
    if (refund && refund.amountCents > 0 && !links.merged.has(refund.id)) {
      links.merged.add(refund.id);
      links.landed.set(txn.id, refund);
      links.credit.set(txn.id, Math.min(refund.amountCents, -txn.amountCents));
    } else if (txn.refundCents && txn.refundCents > 0) {
      const due = Math.min(txn.refundCents, -txn.amountCents);
      links.credit.set(txn.id, due);
      links.dueCents += due;
    }
  }
  return links;
}

/** What an outgoing transaction really costs once refunds are taken off. */
export const netOut = (txn: BudgetTransaction, links: RefundLinks) =>
  txn.amountCents < 0 ? -txn.amountCents - (links.credit.get(txn.id) ?? 0) : 0;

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

/** Money going out that neither a manual pick nor a rule puts on a budget line. */
export const uncategorizedOut = (transactions: BudgetTransaction[], rules: BudgetRule[]) =>
  transactions.filter((txn) => txn.amountCents < 0 && categorize(txn, rules) === null);

const patternNoise = new Set(["paypal", "the", "inc", "llc", "ltd", "com", "www", "http", "https", "pos", "debit", "purchase", "payment", "online"]);

/**
 * A short, broad memo pattern for a rule, like "amazon" from "AMAZON MKTPL*ZH12K".
 * It's always a substring of the lowercased memo, so a rule made from it matches this transaction.
 */
export function suggestPattern(memo: string): string {
  const words = memo.toLowerCase().match(/[a-z]+/g) ?? [];
  const word = words.find((item) => item.length >= 3 && !patternNoise.has(item));
  return word ?? memo.trim().toLowerCase().slice(0, 40);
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
  const links = refundLinks(transactions);
  const owed = commitments.filter(refundDue);
  // A purchase whose refund is already tracked on its commitment isn't counted twice.
  const owedOnCommitment = new Set(owed.map((item) => item.hcbTransactionId));
  const owedOnTransactions = [...links.credit]
    .filter(([id]) => !links.landed.has(id) && !owedOnCommitment.has(id))
    .map(([, cents]) => cents);
  const refundsDueCents = sum(owed.map((item) => item.refundCents ?? 0)) + sum(owedOnTransactions);
  const liabilityCents = unitsToCents(tracker.outstandingUnits, tracker.unitValueMicros);
  const heldCents =
    committedCents + (tracker.countPlanned ? plannedCents : 0) + liabilityCents + finesPendingCents + tracker.reserveCents;
  // Refunds still due are money we're sure is coming back, so it isn't spent.
  const freeCents = tracker.balanceCents - heldCents + refundsDueCents;

  const since = addDays(today, -30);
  const burn30Cents = sum(
    transactions.filter((txn) => txn.amountCents < 0 && txn.date > since && txn.date <= today).map((txn) => netOut(txn, links)),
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
  const links = refundLinks(transactions);
  for (const txn of transactions) {
    if (tracker.startsOn && txn.date < tracker.startsOn) continue;
    if (txn.amountCents < 0) row(bucket(categorize(txn, rules))).spentCents += netOut(txn, links);
    else if (refunds.has(txn.id) && !links.merged.has(txn.id))
      row(bucket(refunds.get(txn.id) ?? categorize(txn, rules))).spentCents -= txn.amountCents;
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

const sameMemo = (memo: string) => memo.trim().toLowerCase().replace(/\s+/g, " ");

/** Outgoing transactions already spoken for as the payment of some commitment. */
const takenPayments = (commitments: BudgetCommitment[], transactions: BudgetTransaction[]) =>
  new Set<string>([
    ...commitments.map((item) => item.hcbTransactionId).filter((id): id is string => !!id),
    ...transactions.filter((txn) => txn.commitmentId).map((txn) => txn.id),
  ]);

/**
 * Payments that can be linked to a repeating item without asking: the same memo as the payment
 * linked by hand, exactly one charge's amount, and nearest to a charge nothing has paid yet.
 */
export function matchPayments(commitments: BudgetCommitment[], transactions: BudgetTransaction[]) {
  const taken = takenPayments(commitments, transactions);
  const matches: { transactionId: string; commitmentId: string }[] = [];
  const oldestFirst = [...transactions].sort((a, b) => a.date.localeCompare(b.date));

  for (const commitment of [...withPayments(commitments, transactions)].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())) {
    const memo = sameMemo(commitment.matchMemo ?? "");
    if (!commitment.repeats || !isOpen(commitment) || !memo) continue;
    const paid = new Set(commitment.paidCharges);
    const since = addDays(chargeStart(commitment), -3);
    for (const txn of oldestFirst) {
      if (txn.amountCents !== -commitmentTotal(commitment) || txn.date < since || taken.has(txn.id)) continue;
      if (sameMemo(txn.memo) !== memo) continue;
      const charge = chargeFor(commitment, txn.date)!;
      if (paid.has(charge) || (commitment.endsOn && charge > commitment.endsOn)) continue;
      paid.add(charge);
      taken.add(txn.id);
      matches.push({ transactionId: txn.id, commitmentId: commitment.id });
    }
  }
  return matches;
}

export type PaymentOptions<T> = {
  /** Payments linked to the item, newest first, with the charge each one covers. */
  linked: { payment: T; charge: string }[];
  /** Outgoing transactions that could be linked next: exact amount first, then newest. */
  candidates: T[];
  /** A candidate that looks like the current charge, for a one-click link. */
  suggestion?: T;
};

/** What the Payments dialog of each repeating item offers. Expects transactions newest first. */
export function paymentOptions<T extends BudgetTransaction>(
  commitments: BudgetCommitment[],
  transactions: T[],
  today: string,
  limit = 10,
) {
  const taken = takenPayments(commitments, transactions);
  const free = transactions.filter((txn) => txn.amountCents < 0 && !taken.has(txn.id));
  const options = new Map<string, PaymentOptions<T>>();

  for (const commitment of commitments) {
    if (!commitment.repeats) continue;
    const total = commitmentTotal(commitment);
    const memo = sameMemo(commitment.matchMemo ?? "");
    const rank = (txn: T) => Number(txn.amountCents === -total) * 2 + Number(!!memo && sameMemo(txn.memo) === memo);
    const linked = transactions
      .filter((txn) => txn.commitmentId === commitment.id && txn.amountCents < 0)
      .map((payment) => ({ payment, charge: chargeFor(commitment, payment.date)! }));
    const candidates = [...free].sort((a, b) => rank(b) - rank(a)).slice(0, limit);

    const start = chargeStart(commitment);
    const index = firstChargeIndex(start, commitment.repeats, today);
    const current = new Set([index, index - 1].filter((n) => n >= 0).map((n) => nthCharge(start, commitment.repeats!, n)));
    const paid = new Set(linked.map((item) => item.charge));
    const suggestion = isOpen(commitment)
      ? candidates.find((txn) => {
          const charge = chargeFor(commitment, txn.date)!;
          return txn.amountCents === -total && current.has(charge) && !paid.has(charge) && Math.abs(daysBetween(charge, txn.date)) <= 5;
        })
      : undefined;
    options.set(commitment.id, { linked, candidates, suggestion });
  }
  return options;
}

export function suggestPayments(commitments: BudgetCommitment[], transactions: BudgetTransaction[]) {
  const linked = takenPayments(commitments, transactions);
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
  const linked = new Set<string | null | undefined>([
    ...commitments.map((item) => item.refundTransactionId),
    ...transactions.map((txn) => txn.refundTransactionId),
  ]);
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

/** Deposits that could be the refund for `purchase`: not already used, dated around or after it, exact amount first. */
export function refundCandidates(
  purchase: BudgetTransaction,
  transactions: BudgetTransaction[],
  taken: Set<string>,
  limit = 8,
) {
  const since = addDays(purchase.date, -3);
  const want = purchase.refundCents || -purchase.amountCents;
  return transactions
    .filter((txn) => txn.amountCents > 0 && txn.date >= since && !taken.has(txn.id))
    .sort((a, b) => Number(b.amountCents === want) - Number(a.amountCents === want) || a.date.localeCompare(b.date))
    .slice(0, limit);
}

/** Every deposit that's already spoken for as some refund. */
export const takenRefunds = (commitments: BudgetCommitment[], transactions: BudgetTransaction[]) =>
  new Set(
    [...commitments.map((item) => item.refundTransactionId), ...transactions.map((txn) => txn.refundTransactionId)].filter(
      (id): id is string => !!id,
    ),
  );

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
  const links = refundLinks(transactions);
  for (const txn of transactions) {
    if (links.merged.has(txn.id)) continue;
    const ms = toDay(txn.date);
    if (ms < firstMs || ms > todayMs) continue;
    const bucket = buckets[Math.floor((ms - firstMs) / (7 * dayMs))];
    if (!bucket) continue;
    if (txn.amountCents < 0) bucket.outCents += netOut(txn, links);
    else bucket.inCents += txn.amountCents;
  }
  return buckets;
}

function sum(values: number[]) {
  let total = 0;
  for (const value of values) total += value;
  return total;
}
