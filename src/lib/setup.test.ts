import { describe, expect, it } from "vitest";
import { setupFinished, setupSteps, type SetupInput } from "./setup";

const fresh: SetupInput = {
  categories: 0,
  rules: 0,
  uncategorizedOut: 0,
  projects: 0,
  commitments: 0,
  members: 1,
  endsOn: null,
  shipsYsws: null,
  currencyName: null,
};

const done = (input: SetupInput) => Object.fromEntries(setupSteps(input).map((step) => [step.key, step.done]));

describe("setupSteps", () => {
  it("starts with nothing done", () => {
    expect(Object.values(done(fresh)).some(Boolean)).toBe(false);
    expect(setupFinished(setupSteps(fresh))).toBe(false);
  });

  it("counts sorting as done when every purchase already has a line, even without rules", () => {
    expect(done({ ...fresh, categories: 2, uncategorizedOut: 0 }).rules).toBe(true);
    expect(done({ ...fresh, categories: 2, uncategorizedOut: 3 }).rules).toBe(false);
    expect(done({ ...fresh, categories: 0, uncategorizedOut: 0 }).rules).toBe(false);
  });

  it("counts a Ships program as bringing in projects before any arrive", () => {
    expect(done({ ...fresh, shipsYsws: "cont.d" }).projects).toBe(true);
  });

  it("finishes without the optional steps", () => {
    const steps = setupSteps({ ...fresh, categories: 1, rules: 1, endsOn: "2027-01-01", projects: 4, commitments: 1 });
    expect(steps.find((step) => step.key === "currency")?.done).toBe(false);
    expect(steps.find((step) => step.key === "people")?.done).toBe(false);
    expect(setupFinished(steps)).toBe(true);
  });
});
