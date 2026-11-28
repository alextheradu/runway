const secondsPerWps = 36_000;

export type WpsProject = { status: "pending" | "approved" | "paid_out" | "recalled"; approvedSeconds: number };
export type WpsTransaction = { id: string; amountCents: number; memo: string; date: string };
export type WpsFine = { id: string; amountCents: number; at: Date };

export const countsForIncome = (project: Pick<WpsProject, "status">) =>
  project.status === "approved" || project.status === "paid_out";

export const wpsFromSeconds = (seconds: number) => Math.round(seconds / 3_600) / 10;

export const earnedCents = (seconds: number, rateCents: number) => Math.round((seconds * rateCents) / secondsPerWps);

export const memoPatterns = (patterns: string) =>
  patterns
    .split(",")
    .map((pattern) => pattern.trim().toLowerCase())
    .filter(Boolean);

export const memoMatches = (memo: string, patterns: string[]) => {
  const text = memo.toLowerCase();
  return patterns.some((pattern) => text.includes(pattern));
};

export type WpsSummary = {
  approvedSeconds: number;
  wps: number;
  earnedCents: number;
  receivedCents: number;
  expectedCents: number;
  finesPaidCents: number;
  finesPendingCents: number;
  recalledCount: number;
};

export function summarizeWps(
  settings: { wpsRateCents: number; incomeMemo: string; fineMemo: string },
  projects: WpsProject[],
  transactions: WpsTransaction[],
  fines: WpsFine[],
): WpsSummary {
  const approvedSeconds = projects.filter(countsForIncome).reduce((sum, project) => sum + project.approvedSeconds, 0);
  const earned = earnedCents(approvedSeconds, settings.wpsRateCents);
  const income = memoPatterns(settings.incomeMemo);
  const fine = memoPatterns(settings.fineMemo);

  const receivedCents = transactions
    .filter((txn) => txn.amountCents > 0 && memoMatches(txn.memo, income))
    .reduce((sum, txn) => sum + txn.amountCents, 0);
  const fineTransfers = transactions.filter((txn) => txn.amountCents < 0 && memoMatches(txn.memo, fine));
  const finesPaidCents = -fineTransfers.reduce((sum, txn) => sum + txn.amountCents, 0);

  return {
    approvedSeconds,
    wps: wpsFromSeconds(approvedSeconds),
    earnedCents: earned,
    receivedCents,
    expectedCents: earned - receivedCents,
    finesPaidCents,
    finesPendingCents: pendingFines(fines, fineTransfers).reduce((sum, item) => sum + item.amountCents, 0),
    recalledCount: projects.filter((project) => project.status === "recalled").length,
  };
}

export function pendingFines(fines: WpsFine[], fineTransfers: WpsTransaction[]) {
  return matchFines(fines, fineTransfers).pending;
}

export function matchFines(fines: WpsFine[], fineTransfers: WpsTransaction[]) {
  const paidBy = new Map<string, string>();
  const used = new Set<string>();
  const byDate = [...fineTransfers].sort((a, b) => a.date.localeCompare(b.date));
  const pending: WpsFine[] = [];
  for (const item of [...fines].sort((a, b) => a.at.getTime() - b.at.getTime())) {
    const from = new Date(item.at.getTime() - 86_400_000).toISOString().slice(0, 10);
    const match = byDate.find((txn) => !used.has(txn.id) && -txn.amountCents === item.amountCents && txn.date >= from);
    if (match) {
      used.add(match.id);
      paidBy.set(item.id, match.id);
    } else pending.push(item);
  }
  return { pending, paidBy, usedTransfers: used };
}
