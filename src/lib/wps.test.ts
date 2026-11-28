import { describe, expect, it } from "vitest";
import { earnedCents, pendingFines, summarizeWps, wpsFromSeconds } from "./wps";

const settings = { wpsRateCents: 8500, incomeMemo: "payouts clearinghouse", fineMemo: "to fines" };
const hours = (value: number) => Math.round(value * 3600);

describe("wps math", () => {
  it("10 approved hours is one weighted project", () => {
    expect(wpsFromSeconds(hours(10))).toBe(1);
    expect(wpsFromSeconds(hours(41.24))).toBe(4.1);
    expect(earnedCents(hours(10), 8500)).toBe(8500);
    expect(earnedCents(hours(10.6), 8500)).toBe(9010);
  });

  it("earns on approved and paid-out projects only", () => {
    const summary = summarizeWps(
      settings,
      [
        { status: "approved", approvedSeconds: hours(10) },
        { status: "paid_out", approvedSeconds: hours(20) },
        { status: "recalled", approvedSeconds: hours(50) },
        { status: "pending", approvedSeconds: hours(5) },
      ],
      [],
      [],
    );
    expect(summary.wps).toBe(3);
    expect(summary.earnedCents).toBe(25500);
    expect(summary.recalledCount).toBe(1);
  });

  it("subtracts HQ payouts from earned, and counts fine transfers", () => {
    const summary = summarizeWps(
      settings,
      [{ status: "paid_out", approvedSeconds: hours(30) }],
      [
        { id: "a", amountCents: 9010, memo: "Transfer from Payouts Clearinghouse", date: "2026-11-11" },
        { id: "b", amountCents: 5000, memo: "Transfer from YSWS - Budget - Antonio", date: "2026-10-17" },
        { id: "c", amountCents: -809, memo: "Transfer from contd to Fines", date: "2026-11-25" },
        { id: "d", amountCents: -1500, memo: "Grant to Xander", date: "2026-11-25" },
      ],
      [],
    );
    expect(summary.receivedCents).toBe(9010);
    expect(summary.expectedCents).toBe(25500 - 9010);
    expect(summary.finesPaidCents).toBe(809);
  });

  it("goes negative when HQ already paid for a project that was recalled", () => {
    const summary = summarizeWps(
      settings,
      [{ status: "recalled", approvedSeconds: hours(10) }],
      [{ id: "a", amountCents: 8500, memo: "Transfer from Payouts Clearinghouse", date: "2026-11-11" }],
      [],
    );
    expect(summary.expectedCents).toBe(-8500);
  });
});

describe("pendingFines", () => {
  it("settles a reported fine with a same-amount transfer after it, once", () => {
    const early = { id: "f1", amountCents: 809, at: new Date("2026-11-24T12:00:00Z") };
    const late = { id: "f2", amountCents: 809, at: new Date("2026-11-26T12:00:00Z") };
    const transfer = { id: "t", amountCents: -809, memo: "to Fines", date: "2026-11-25" };
    expect(pendingFines([early, late], [transfer]).map((item) => item.id)).toEqual(["f2"]);
  });

  it("ignores transfers from before the fine", () => {
    const fine = { id: "f", amountCents: 500, at: new Date("2026-11-20T12:00:00Z") };
    expect(pendingFines([fine], [{ id: "t", amountCents: -500, memo: "", date: "2026-11-01" }])).toHaveLength(1);
  });
});

describe("matchFines", () => {
  it("reports which transfer paid which fine", async () => {
    const { matchFines } = await import("./wps");
    const fine = { id: "f", amountCents: 809, at: new Date("2026-11-24T12:00:00Z") };
    const result = matchFines([fine], [{ id: "t", amountCents: -809, memo: "", date: "2026-11-25" }]);
    expect(result.paidBy.get("f")).toBe("t");
    expect(result.usedTransfers.has("t")).toBe(true);
    expect(result.pending).toHaveLength(0);
  });
});
