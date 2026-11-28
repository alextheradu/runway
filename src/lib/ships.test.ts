import { describe, expect, it } from "vitest";
import { entryAuthor, entryTitle, parseEntry, sameProgram } from "./ships";

const raw = {
  id: "recps6Q0q9bdPbvAH",
  ysws: "Terra",
  approved_at: 1795392000,
  code_url: "https://github.com/someone/python-rpg-game",
  demo_url: "null",
  description: "A terminal RPG.",
  github_username: "someone",
  hours: 10,
  display_name: "null",
  slack_id: "null",
};

describe("parseEntry", () => {
  it("reads Ships' fields and treats the string \"null\" as missing", () => {
    const entry = parseEntry(raw)!;
    expect(entry.approvedAt?.toISOString()).toBe("2026-11-23T00:00:00.000Z");
    expect(entry.hours).toBe(10);
    expect(entry.demoUrl).toBeNull();
    expect(entry.displayName).toBeNull();
    expect(entryAuthor(entry)).toBe("someone");
  });

  it("turns unusable hours into zero", () => {
    expect(parseEntry({ ...raw, hours: "null" })!.hours).toBe(0);
    expect(parseEntry({ ...raw, hours: "2.5" })!.hours).toBe(2.5);
    expect(parseEntry({ ...raw, hours: -3 })!.hours).toBe(0);
  });

  it("skips entries without an id or program", () => {
    expect(parseEntry({ ...raw, ysws: "" })).toBeNull();
    expect(parseEntry({ ...raw, id: null })).toBeNull();
    expect(parseEntry("nope")).toBeNull();
  });
});

describe("entryTitle", () => {
  it("prefers the repo name", () => {
    expect(entryTitle(parseEntry(raw)!)).toBe("python-rpg-game");
    expect(entryTitle(parseEntry({ ...raw, code_url: "https://github.com/a/b.git" })!)).toBe("b");
  });

  it("falls back to the description", () => {
    expect(entryTitle(parseEntry({ ...raw, code_url: "https://example.com" })!)).toBe("A terminal RPG.");
    expect(entryTitle(parseEntry({ ...raw, code_url: null, description: "x".repeat(100) })!)).toHaveLength(80);
  });
});

it("matches programs loosely", () => {
  expect(sameProgram(" terra", "Terra")).toBe(true);
  expect(sameProgram("Terra", "Terrain")).toBe(false);
});
