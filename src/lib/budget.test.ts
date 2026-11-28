import { describe, expect, it } from "vitest";
import {
  categorize,
  rollupCategories,
  suggestPayments,
  summarize,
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

describe("rollupCategories", () => {
  it("sums spend and open commitments per line, with an uncategorized bucket", () => {
    const rows = rollupCategories(
      { startsOn: "2026-11-01", countPlanned: true },
      [{ id: "shop", allocatedCents: 50_000 }],
      [{ categoryId: "shop", field: "memo", pattern: "amazon" }],
      [commitment({ categoryId: "shop", unitCents: 10_000 }), commitment({ categoryId: null, unitCents: 2_000 })],
      [
        txn({ memo: "Amazon", amountCents: -15_000 }),
        txn({ memo: "Amazon", amountCents: -90_000, date: "2026-10-30" }),
        txn({ memo: "Pizza", amountCents: -3_000 }),
        txn({ memo: "Donation", amountCents: 20_000 }),
      ],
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
