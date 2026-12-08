import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { paymentOptions, rollupCategories, suggestPayments, suggestRefunds, summarize, weeklySpend } from "./budget";
import { db, projectEvents, projects, type Tracker } from "./db";
import { loadBudgetData, todayIso } from "./trackers";
import { summarizeWps } from "./wps";

export async function getOverview(tracker: Tracker) {
  const [data, projectList, fineEvents] = await Promise.all([
    loadBudgetData(tracker.id),
    db.select().from(projects).where(eq(projects.trackerId, tracker.id)).orderBy(desc(projects.updatedAt)),
    db
      .select()
      .from(projectEvents)
      .where(and(eq(projectEvents.trackerId, tracker.id), eq(projectEvents.type, "fined")))
      .orderBy(desc(projectEvents.at)),
  ]);
  const today = todayIso();
  const wps = summarizeWps(
    tracker,
    projectList,
    data.transactionList,
    fineEvents.map((item) => ({ id: item.id, amountCents: item.amountCents ?? 0, at: item.at })),
  );
  const summary = summarize(tracker, data.commitmentList, data.transactionList, today, {
    finesPendingCents: wps.finesPendingCents,
  });
  const rollups = rollupCategories(tracker, data.categoryList, data.ruleList, data.commitmentList, data.transactionList, today);
  const suggestions = suggestPayments(data.commitmentList, data.transactionList);
  const refundSuggestions = suggestRefunds(data.commitmentList, data.transactionList);
  const payments = paymentOptions(data.commitmentList, data.transactionList, today);
  const weeks = weeklySpend(data.transactionList, today, 12);
  return { ...data, projectList, fineEvents, today, summary, wps, rollups, suggestions, refundSuggestions, payments, weeks };
}

export type Overview = Awaited<ReturnType<typeof getOverview>>;
