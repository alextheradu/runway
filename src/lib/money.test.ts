import { describe, expect, it } from "vitest";
import { formatCents, parseDollars, parseUnitValue, unitsToCents } from "./money";
import { parseHcbSlug } from "./hcbLink";

describe("parseDollars", () => {
  it.each([
    ["12", 1200],
    ["$1,234.5", 123450],
    ["0.07", 7],
    [".5", 50],
    ["-20", -2000],
    ["−3.10", -310],
  ])("%s → %i cents", (input, cents) => expect(parseDollars(input)).toBe(cents));

  it.each(["", "abc", "1.234", "1e5", "--1"])("rejects %j", (input) => expect(parseDollars(input)).toBeNull());
});

describe("formatCents", () => {
  it("formats signs", () => {
    expect(formatCents(-123456)).toBe("−$1,234.56");
    expect(formatCents(500, { signed: true })).toBe("+$5.00");
    expect(formatCents(123456, { whole: true })).toBe("$1,235");
  });
});

describe("unit values", () => {
  it("keeps sub-cent rates exact", () => {
    expect(parseUnitValue("0.005")).toBe(5_000);
    expect(parseUnitValue("$1.25")).toBe(1_250_000);
    expect(parseUnitValue("abc")).toBeNull();
    expect(unitsToCents(1_000, 5_000)).toBe(500);
    expect(unitsToCents(3, 3_333)).toBe(1);
  });
});

describe("parseHcbSlug", () => {
  it.each([
    ["contd", "contd"],
    ["https://hcb.hackclub.com/contd", "contd"],
    ["hcb.hackclub.com/Some-Org/transactions?page=2", "some-org"],
    ["https://hcb.hackclub.com/api/v3/organizations/hq.json", "hq"],
    ["https://bank.hackclub.com/hq", "hq"],
  ])("%s → %s", (input, slug) => expect(parseHcbSlug(input)).toBe(slug));

  it.each(["", "https://example.com/contd", "https://hcb.hackclub.com/", "not a slug!"])("rejects %j", (input) =>
    expect(parseHcbSlug(input)).toBeNull(),
  );
});
