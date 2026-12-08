import { describe, expect, it } from "vitest";
import {
  categorize,
  chargeFor,
  chargesLeft,
  commitmentHeld,
  currentCharge,
  isLive,
  matchPayments,
  nextCharge,
  paymentOptions,
  withPayments,
  nthCharge,
  rollupCategories,
  suggestPayments,
  refundCandidates,
  refundLinks,
  suggestRefunds,
  takenRefunds,
  summarize,
  suggestPattern,
  uncategorizedOut,
  weeklySpend,
  type BudgetCommitment,
  type BudgetTracker,
  type BudgetTransaction,
} from "./budget";

const tracker: BudgetTracker = {
  balanceCents: 100_000,
  reserveCents: 5_000,
  countPlanned: true,
  outstandingUnits: 2_000,
  unitValueMicros: 10_000,
  startsOn: null,
  endsOn: null,
};

const commitment = (overrides: Partial<BudgetCommitment>): BudgetCommitment => ({
  id: crypto.randomUUID(),
  categoryId: null,
  status: "committed",
  quantity: 1,
  unitCents: 1_000,
  createdAt: new Date("2026-11-01T12:00:00Z"),
  hcbTransactionId: null,
  ...overrides,
});

const txn = (overrides: Partial<BudgetTransaction>): BudgetTransaction => ({
  id: `txn_${crypto.randomUUID()}`,
  amountCents: -1_000,
  memo: "",
  date: "2026-11-20",
  type: "card_charge",
  categoryId: null,
  ...overrides,
});

describe("summarize", () => {
  it("subtracts everything held from the balance", () => {
    const summary = summarize(
      tracker,
      [
        commitment({ quantity: 3, unitCents: 10_000 }),
        commitment({ status: "planned", unitCents: 7_000 }),
        commitment({ status: "paid", unitCents: 50_000 }),
        commitment({ status: "cancelled", unitCents: 50_000 }),
      ],
      [],
      "2026-11-27",
    );
    expect(summary.committedCents).toBe(30_000);
    expect(summary.plannedCents).toBe(7_000);
    expect(summary.liabilityCents).toBe(2_000);
    expect(summary.heldCents).toBe(30_000 + 7_000 + 2_000 + 5_000);
    expect(summary.freeCents).toBe(56_000);
    expect(summary.health).toBe("healthy");
  });

  it("leaves planned items out when the tracker says so", () => {
    const summary = summarize(
      { ...tracker, countPlanned: false },
      [commitment({ status: "planned", unitCents: 7_000 })],
      [],
      "2026-11-27",
    );
    expect(summary.freeCents).toBe(100_000 - 2_000 - 5_000);
  });

  it("flags overcommitment as over", () => {
    const summary = summarize(tracker, [commitment({ unitCents: 99_000 })], [], "2026-11-27");
    expect(summary.freeCents).toBeLessThan(0);
    expect(summary.health).toBe("over");
    expect(summary.runwayDays).toBeNull();
  });

  it("is tight when free money covers less than a month of spending", () => {
    const summary = summarize(
      tracker,
      [commitment({ unitCents: 60_000 })],
      [txn({ amountCents: -40_000, date: "2026-11-15" })],
      "2026-11-27",
    );
    expect(summary.freeCents).toBe(33_000);
    expect(summary.burn30Cents).toBe(40_000);
    expect(summary.health).toBe("tight");
  });

  it("computes runway and the end-date projection from the last 30 days", () => {
    const summary = summarize(
      { ...tracker, endsOn: "2026-12-27" },
      [],
      [
        txn({ amountCents: -30_000, date: "2026-11-10" }),
        txn({ amountCents: -99_000, date: "2026-10-01" }),
        txn({ amountCents: 50_000, date: "2026-11-11" }),
      ],
      "2026-11-27",
    );
    expect(summary.burn30Cents).toBe(30_000);
    expect(summary.freeCents).toBe(93_000);
    expect(summary.runwayDays).toBe(93);
    expect(summary.daysLeft).toBe(30);
    expect(summary.projectedAtEndCents).toBe(63_000);
  });

  it("is tight when the end-date projection goes negative", () => {
    const summary = summarize(
      { ...tracker, endsOn: "2027-06-01", reserveCents: 0, outstandingUnits: 0 },
      [],
      [txn({ amountCents: -20_000, date: "2026-11-20" })],
      "2026-11-27",
    );
    expect(summary.freeCents).toBe(100_000);
    expect(summary.projectedAtEndCents).toBeLessThan(0);
    expect(summary.health).toBe("tight");
  });
});

describe("categorize", () => {
  const rules = [
    { categoryId: "shop", field: "memo" as const, pattern: "amazon" },
    { categoryId: "grants", field: "type" as const, pattern: "card_grant" },
  ];

  it("prefers the manual category", () => {
    expect(categorize(txn({ memo: "AMAZON.COM", categoryId: "manual" }), rules)).toBe("manual");
  });
  it("matches memo case-insensitively", () => {
    expect(categorize(txn({ memo: "AMAZON MKTPL*123" }), rules)).toBe("shop");
  });
  it("matches type exactly", () => {
    expect(categorize(txn({ type: "card_grant" }), rules)).toBe("grants");
    expect(categorize(txn({ type: "card_grant_topup" }), rules)).toBeNull();
  });
});

describe("uncategorizedOut", () => {
  it("lists only money going out with no manual line and no rule", () => {
    const rules = [{ categoryId: "shop", field: "memo" as const, pattern: "amazon" }];
    const loose = txn({ memo: "DIGIKEY" });
    const list = [txn({ memo: "AMAZON" }), txn({ memo: "Mouser", categoryId: "parts" }), txn({ memo: "Refund", amountCents: 500 }), loose];
    expect(uncategorizedOut(list, rules)).toEqual([loose]);
  });
});

describe("suggestPattern", () => {
  it("takes the first real word of the memo", () => {
    expect(suggestPattern("AMAZON MKTPL*ZH12K")).toBe("amazon");
    expect(suggestPattern("DIGIKEY ELECTRONICS")).toBe("digikey");
  });
  it("skips payment processors and short codes", () => {
    expect(suggestPattern("PAYPAL *JLCPCB")).toBe("jlcpcb");
    expect(suggestPattern("SQ *BOBA SHOP")).toBe("boba");
  });
  it("always matches the memo it came from", () => {
    for (const memo of ["AMAZON MKTPL*ZH12K", "PAYPAL *JLCPCB", "Card grant to Ana", "12345", "  X  "]) {
      const pattern = suggestPattern(memo);
      expect(pattern.length).toBeGreaterThan(0);
      expect(memo.toLowerCase()).toContain(pattern);
    }
  });
});

describe("rollupCategories", () => {
  it("sums spend and open commitments per line, with an uncategorized bucket", () => {
    const rows = rollupCategories(
      { startsOn: "2026-11-01", endsOn: null, countPlanned: true },
      [{ id: "shop", allocatedCents: 50_000 }],
      [{ categoryId: "shop", field: "memo", pattern: "amazon" }],
      [commitment({ categoryId: "shop", unitCents: 10_000 }), commitment({ categoryId: null, unitCents: 2_000 })],
      [
        txn({ memo: "Amazon", amountCents: -15_000 }),
        txn({ memo: "Amazon", amountCents: -90_000, date: "2026-10-30" }),
        txn({ memo: "Pizza", amountCents: -3_000 }),
        txn({ memo: "Donation", amountCents: 20_000 }),
      ],
      "2026-11-27",
    );
    expect(rows).toEqual([
      { categoryId: "shop", allocatedCents: 50_000, spentCents: 15_000, openCents: 10_000, remainingCents: 25_000 },
      { categoryId: null, allocatedCents: 0, spentCents: 3_000, openCents: 2_000, remainingCents: -5_000 },
    ]);
  });
});

describe("suggestPayments", () => {
  it("matches an exact charge after the commitment was logged, once", () => {
    const first = commitment({ unitCents: 4_200 });
    const second = commitment({ unitCents: 4_200, createdAt: new Date("2026-11-02T00:00:00Z") });
    const early = txn({ amountCents: -4_200, date: "2026-10-01" });
    const match = txn({ amountCents: -4_200, date: "2026-11-05" });
    const suggestions = suggestPayments([first, second], [early, match]);
    expect(suggestions.get(first.id)?.id).toBe(match.id);
    expect(suggestions.has(second.id)).toBe(false);
  });

  it("skips transactions already linked to another commitment", () => {
    const paid = txn({ amountCents: -4_200, date: "2026-11-05" });
    const suggestions = suggestPayments(
      [commitment({ unitCents: 4_200 }), commitment({ status: "paid", unitCents: 4_200, hcbTransactionId: paid.id })],
      [paid],
    );
    expect(suggestions.size).toBe(0);
  });
});

describe("repeating commitments", () => {
  const monthly = (overrides: Partial<BudgetCommitment> = {}) =>
    commitment({ repeats: "monthly", unitCents: 2_000, dueOn: "2026-10-31", ...overrides });

  it("steps months and clamps to the last day", () => {
    expect(nthCharge("2026-01-31", "monthly", 1)).toBe("2026-02-28");
    expect(nthCharge("2026-01-31", "monthly", 2)).toBe("2026-03-31");
    expect(nthCharge("2028-02-29", "yearly", 1)).toBe("2029-02-28");
    expect(nthCharge("2026-11-27", "weekly", 2)).toBe("2026-12-11");
  });

  it("finds the next charge on or after today", () => {
    expect(nextCharge(monthly(), "2026-11-27")).toBe("2026-11-30");
    expect(nextCharge(monthly(), "2026-11-30")).toBe("2026-11-30");
    expect(nextCharge(monthly({ endsOn: "2026-11-29" }), "2026-11-27")).toBeNull();
  });

  it("holds every charge left through its end date", () => {
    const item = monthly({ endsOn: "2027-01-31" });
    expect(chargesLeft(item, "2026-11-27")).toBe(3);
    expect(commitmentHeld(item, "2026-11-27")).toBe(6_000);
  });

  it("falls back to the program end, then to just the next charge", () => {
    expect(commitmentHeld(monthly(), "2026-11-27", "2026-12-31")).toBe(4_000);
    expect(chargesLeft(monthly(), "2026-11-27")).toBeNull();
    expect(commitmentHeld(monthly(), "2026-11-27")).toBe(2_000);
  });

  it("counts daily charges arithmetically, today included", () => {
    const daily = commitment({ repeats: "daily", unitCents: 100, dueOn: "2026-11-01", endsOn: "2026-11-30" });
    expect(chargesLeft(daily, "2026-11-27")).toBe(4);
    expect(commitmentHeld(daily, "2026-12-01")).toBe(0);
    expect(isLive(daily, "2026-12-01")).toBe(false);
  });

  it("holds nothing once stopped, and feeds the summary", () => {
    expect(commitmentHeld(monthly({ status: "cancelled" }), "2026-11-27", "2026-12-31")).toBe(0);
    const summary = summarize({ ...tracker, endsOn: "2026-12-31" }, [monthly()], [], "2026-11-27");
    expect(summary.committedCents).toBe(4_000);
  });

  it("is never suggested as a one-off payment", () => {
    expect(suggestPayments([monthly()], [txn({ amountCents: -2_000, date: "2026-11-30" })]).size).toBe(0);
  });
});

describe("refunds", () => {
  it("counts refunds due as money that isn't spent", () => {
    const summary = summarize(
      tracker,
      [
        commitment({ status: "paid", unitCents: 5_000, refundCents: 5_000 }),
        commitment({ status: "paid", unitCents: 5_000, refundCents: 2_000, refundedAt: new Date() }),
        commitment({ status: "cancelled", unitCents: 5_000, refundCents: 5_000 }),
        commitment({ unitCents: 3_000, refundCents: 3_000 }),
      ],
      [],
      "2026-11-27",
    );
    expect(summary.refundsDueCents).toBe(5_000);
    expect(summary.committedCents).toBe(3_000);
    expect(summary.freeCents).toBe(100_000 - 3_000 - 2_000 - 5_000 + 5_000);
  });

  it("matches an incoming deposit after the purchase was paid", () => {
    const item = commitment({ status: "paid", unitCents: 5_000, refundCents: 5_000, closedAt: new Date("2026-11-10T00:00:00Z") });
    const before = txn({ amountCents: 5_000, date: "2026-11-01" });
    const deposit = txn({ amountCents: 5_000, date: "2026-11-15" });
    expect(suggestRefunds([item], [before, deposit]).get(item.id)?.id).toBe(deposit.id);
  });

  it("takes a linked refund back off the line's spend", () => {
    const deposit = txn({ amountCents: 4_000, memo: "Refund" });
    const rows = rollupCategories(
      { startsOn: null, endsOn: null, countPlanned: true },
      [{ id: "hw", allocatedCents: 10_000 }],
      [],
      [commitment({ status: "paid", categoryId: "hw", unitCents: 4_000, refundCents: 4_000, refundedAt: new Date(), refundTransactionId: deposit.id })],
      [txn({ amountCents: -4_000, categoryId: "hw" }), deposit],
      "2026-11-27",
    );
    expect(rows[0]).toMatchObject({ categoryId: "hw", spentCents: 0, remainingCents: 10_000 });
  });
});

describe("transaction refunds", () => {
  const line = [{ id: "ai", allocatedCents: 10_000 }];
  const rollup = (transactions: BudgetTransaction[]) =>
    rollupCategories({ startsOn: null, endsOn: null, countPlanned: true }, line, [], [], transactions, "2026-11-27")[0];

  it("nets a purchase merged with the deposit that refunded it", () => {
    const back = txn({ amountCents: 2_500, date: "2026-11-05", memo: "From HQ Claude Clearinghouse" });
    const out = txn({ amountCents: -2_500, date: "2026-11-01", categoryId: "ai", refundTransactionId: back.id });
    expect(rollup([out, back]).spentCents).toBe(0);
    const weeks = weeklySpend([out, back], "2026-11-27", 5);
    expect(weeks.reduce((total, week) => total + week.outCents + week.inCents, 0)).toBe(0);
    expect(summarize(tracker, [], [out, back], "2026-11-10").burn30Cents).toBe(0);
  });

  it("keeps the part of a partial refund that didn't come back", () => {
    const back = txn({ amountCents: 1_000 });
    const out = txn({ amountCents: -2_500, categoryId: "ai", refundTransactionId: back.id });
    expect(rollup([out, back]).spentCents).toBe(1_500);
  });

  it("doesn't spend a refund that's still on its way, and counts it as free", () => {
    const out = txn({ amountCents: -4_000, categoryId: "ai", refundCents: 4_000 });
    expect(rollup([out]).spentCents).toBe(0);
    const base = summarize(tracker, [], [], "2026-11-27");
    const summary = summarize(tracker, [], [out], "2026-11-27");
    expect(summary.refundsDueCents).toBe(4_000);
    expect(summary.freeCents).toBe(base.freeCents + 4_000);
  });

  it("stops counting it as due once the deposit is merged", () => {
    const back = txn({ amountCents: 4_000 });
    const out = txn({ amountCents: -4_000, refundCents: 4_000, refundTransactionId: back.id });
    expect(summarize(tracker, [], [out, back], "2026-11-27").refundsDueCents).toBe(0);
  });

  it("doesn't double count a refund already tracked on its commitment", () => {
    const out = txn({ amountCents: -5_000, refundCents: 5_000 });
    const item = commitment({ status: "paid", unitCents: 5_000, refundCents: 5_000, hcbTransactionId: out.id });
    expect(summarize(tracker, [item], [out], "2026-11-27").refundsDueCents).toBe(5_000);
  });

  it("never lets one deposit refund two purchases", () => {
    const back = txn({ amountCents: 1_000 });
    const first = txn({ amountCents: -1_000, refundTransactionId: back.id });
    const second = txn({ amountCents: -1_000, refundTransactionId: back.id });
    expect(refundLinks([first, second, back]).credit.size).toBe(1);
  });

  it("suggests unused deposits around the purchase, exact amount first", () => {
    const out = txn({ amountCents: -3_000, date: "2026-11-10" });
    const early = txn({ amountCents: 3_000, date: "2026-10-01" });
    const other = txn({ amountCents: 900, date: "2026-11-11" });
    const exact = txn({ amountCents: 3_000, date: "2026-11-20" });
    const used = txn({ amountCents: 3_000, date: "2026-11-12" });
    const linked = txn({ amountCents: -3_000, refundTransactionId: used.id });
    const all = [out, early, other, exact, used, linked];
    expect(refundCandidates(out, all, takenRefunds([], all)).map((item) => item.id)).toEqual([exact.id, other.id]);
  });
});

describe("weeklySpend", () => {
  it("buckets by Monday-start weeks", () => {
    const weeks = weeklySpend(
      [txn({ amountCents: -500, date: "2026-11-23" }), txn({ amountCents: 700, date: "2026-11-22" })],
      "2026-11-27",
      2,
    );
    expect(weeks).toEqual([
      { weekStart: "2026-11-16", outCents: 0, inCents: 700 },
      { weekStart: "2026-11-23", outCents: 500, inCents: 0 },
    ]);
  });
});

describe("payments on repeating commitments", () => {
  const memo = "Transfer from contd to HQ Claude Clearinghouse";
  const seat = (overrides: Partial<BudgetCommitment> = {}) =>
    commitment({ id: "seat", repeats: "monthly", unitCents: 12_500, dueOn: "2026-11-10", ...overrides });
  const pay = (date: string, overrides: Partial<BudgetTransaction> = {}) =>
    txn({ amountCents: -12_500, memo, date, commitmentId: "seat", ...overrides });
  const paid = (item: BudgetCommitment, ...payments: BudgetTransaction[]) => withPayments([item], payments)[0];

  it("gives a payment to the nearest charge, early or late", () => {
    expect(chargeFor(seat(), "2026-12-08")).toBe("2026-12-10");
    expect(chargeFor(seat(), "2026-12-10")).toBe("2026-12-10");
    expect(chargeFor(seat(), "2026-12-24")).toBe("2026-12-10");
    expect(chargeFor(seat(), "2026-12-27")).toBe("2027-01-10");
    expect(chargeFor(seat(), "2026-10-01")).toBe("2026-11-10");
    expect(chargeFor(commitment({}), "2026-12-08")).toBeNull();
  });

  it("stops holding a charge once its payment lands early", () => {
    const item = seat({ endsOn: "2027-01-31" });
    expect(commitmentHeld(item, "2026-12-07")).toBe(25_000);
    const early = paid(item, pay("2026-12-07"));
    expect(early.paidCharges).toEqual(["2026-12-10"]);
    expect(chargesLeft(early, "2026-12-07")).toBe(1);
    expect(commitmentHeld(early, "2026-12-07")).toBe(12_500);
    expect(nextCharge(early, "2026-12-07")).toBe("2027-01-10");
    expect(currentCharge(early, "2026-12-07")).toEqual({ on: "2026-12-10", paid: true });
  });

  it("keeps holding a charge that came due but hasn't landed", () => {
    const item = paid(seat({ endsOn: "2027-01-31" }), pay("2026-11-10"));
    expect(currentCharge(item, "2026-12-12")).toEqual({ on: "2026-12-10", paid: false });
    expect(commitmentHeld(item, "2026-12-12")).toBe(25_000);
    const landed = paid(seat({ endsOn: "2027-01-31" }), pay("2026-11-10"), pay("2026-12-13"));
    expect(currentCharge(landed, "2026-12-13")).toEqual({ on: "2026-12-10", paid: true });
    expect(commitmentHeld(landed, "2026-12-13")).toBe(12_500);
  });

  it("stays live until the last charge lands", () => {
    const item = paid(seat({ endsOn: "2026-12-31" }), pay("2026-11-10"));
    expect(isLive(item, "2027-01-02")).toBe(true);
    expect(commitmentHeld(item, "2027-01-02")).toBe(12_500);
    expect(isLive(paid(item, pay("2026-11-10"), pay("2026-12-11")), "2027-01-02")).toBe(false);
  });

  it("leaves items without linked payments alone", () => {
    const item = paid(seat({ endsOn: "2027-01-31" }));
    expect(currentCharge(item, "2026-12-12")).toBeNull();
    expect(commitmentHeld(item, "2026-12-12")).toBe(12_500);
    // The charge before the first linked payment isn't chased either.
    expect(commitmentHeld(paid(seat({ endsOn: "2027-01-31" }), pay("2026-12-12")), "2026-12-12")).toBe(12_500);
  });

  it("holds the next unpaid charge when there's no end", () => {
    expect(commitmentHeld(paid(seat(), pay("2026-12-07")), "2026-12-07")).toBe(12_500);
    expect(commitmentHeld(paid(seat(), pay("2026-11-10")), "2026-12-12")).toBe(25_000);
  });

  it("links later payments with the same memo and amount, one per charge", () => {
    const item = seat({ matchMemo: memo });
    const first = pay("2026-11-10", { id: "nov" });
    const december = pay("2026-12-09", { id: "dec", commitmentId: null, memo: `  ${memo.toUpperCase()} ` });
    const twin = pay("2026-12-09", { id: "twin", commitmentId: null });
    const other = pay("2026-12-09", { id: "other", commitmentId: null, amountCents: -800 });
    const elsewhere = pay("2026-12-09", { id: "elsewhere", commitmentId: null, memo: "Figma" });
    const old = pay("2026-09-01", { id: "old", commitmentId: null });
    expect(matchPayments([item], [first, december, twin, other, elsewhere, old])).toEqual([
      { transactionId: "dec", commitmentId: "seat" },
    ]);
    // A second seat with the same memo takes the twin.
    const second = seat({ id: "seat-2", matchMemo: memo, createdAt: new Date("2026-11-02T12:00:00Z") });
    expect(matchPayments([item, second], [first, december, twin])).toEqual([
      { transactionId: "dec", commitmentId: "seat" },
      { transactionId: "twin", commitmentId: "seat-2" },
    ]);
  });

  it("doesn't match on its own until a payment was linked by hand, or once stopped", () => {
    const december = pay("2026-12-09", { commitmentId: null });
    expect(matchPayments([seat()], [december])).toEqual([]);
    expect(matchPayments([seat({ matchMemo: memo, status: "cancelled" })], [december])).toEqual([]);
    const oneOff = commitment({ hcbTransactionId: december.id, unitCents: 12_500 });
    expect(matchPayments([seat({ matchMemo: memo }), oneOff], [december])).toEqual([]);
  });

  it("offers the charge that just landed, exact amount first", () => {
    const item = seat();
    const coffee = pay("2026-12-09", { id: "coffee", commitmentId: null, amountCents: -450, memo: "Coffee" });
    const december = pay("2026-12-08", { id: "dec", commitmentId: null });
    const november = pay("2026-11-10", { id: "nov" });
    const options = paymentOptions([item], [coffee, december, november], "2026-12-09").get("seat")!;
    expect(options.linked).toEqual([{ payment: november, charge: "2026-11-10" }]);
    expect(options.candidates.map((item) => item.id)).toEqual(["dec", "coffee"]);
    expect(options.suggestion?.id).toBe("dec");
    const stale = paymentOptions([item], [pay("2026-10-20", { id: "stale", commitmentId: null })], "2026-12-09").get("seat")!;
    expect(stale.suggestion).toBeUndefined();
  });

  it("keeps a linked payment out of one-off suggestions", () => {
    const oneOff = commitment({ id: "one", unitCents: 12_500, createdAt: new Date("2026-11-01T12:00:00Z") });
    expect(suggestPayments([oneOff, seat()], [pay("2026-11-10")]).size).toBe(0);
  });
});
