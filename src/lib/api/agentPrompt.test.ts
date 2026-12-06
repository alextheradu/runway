import { describe, expect, it } from "vitest";
import { agentPrompt, type AgentPromptInput } from "./agentPrompt";

const input: AgentPromptInput = {
  appUrl: "https://runway.example.com",
  trackerName: "Terra",
  trackerSlug: "terra",
  shipsYsws: null,
  currencyName: null,
  unitValueMicros: 0,
};

describe("agentPrompt", () => {
  it("points at this tracker and never holds a key", () => {
    const prompt = agentPrompt(input);
    expect(prompt).toContain("https://runway.example.com/api/v1/events");
    expect(prompt).toContain("https://runway.example.com/t/terra/api-keys");
    expect(prompt).not.toMatch(/rw_[A-Za-z0-9]/);
  });

  it("ends with the manual steps", () => {
    const prompt = agentPrompt(input);
    expect(prompt.indexOf("What you need to do")).toBeGreaterThan(prompt.indexOf("## Step 8"));
  });

  it("tells the agent to send every event when Ships is off", () => {
    expect(agentPrompt(input)).toContain("Send all four event");
  });

  it("stops approvals from counting twice when Ships imports them", () => {
    const prompt = agentPrompt({ ...input, shipsYsws: "Terra" });
    expect(prompt).toContain("Do NOT send `approved` events");
    expect(prompt).toContain("ships:rec");
  });

  it("keeps the currency value the tracker already has", () => {
    const prompt = agentPrompt({ ...input, currencyName: "shells", unitValueMicros: 100_000 });
    expect(prompt).toContain('"shells" worth $0.1 each');
    expect(prompt).toContain("leave `unitValue` out");
  });
});
