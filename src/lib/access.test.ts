import { describe, expect, it } from "vitest";
import { canCreateTrackers, canManagePeople, canRemove, isAdminEmail, isStaffEmail, roleProblem } from "./access";

const policy = { staffDomains: ["hackclub.com"], adminEmails: ["boss@gmail.com"] };

describe("access rules", () => {
  it("knows staff by domain, case-insensitively", () => {
    expect(isStaffEmail("Orpheus@HackClub.com", policy)).toBe(true);
    expect(isStaffEmail("teen@gmail.com", policy)).toBe(false);
    expect(isStaffEmail("x@hackclub.com.evil.io", policy)).toBe(false);
    expect(isStaffEmail(null, policy)).toBe(false);
  });

  it("treats admins as staff, by exact address", () => {
    expect(isAdminEmail("Boss@Gmail.com ", policy)).toBe(true);
    expect(isAdminEmail("boss2@gmail.com", policy)).toBe(false);
    expect(isStaffEmail("boss@gmail.com", policy)).toBe(true);
    expect(canCreateTrackers("boss@gmail.com", policy)).toBe(true);
    expect(roleProblem("boss@gmail.com", "owner", policy)).toBeNull();
  });

  it("lets only staff create trackers and manage people", () => {
    expect(canCreateTrackers("a@hackclub.com", policy)).toBe(true);
    expect(canCreateTrackers("teen@gmail.com", policy)).toBe(false);
    expect(canManagePeople("a@hackclub.com", policy)).toBe(true);
    expect(canManagePeople("teen@gmail.com", policy)).toBe(false);
  });

  it("lets staff add anyone as an organizer, but only staff as owners", () => {
    expect(roleProblem("teen@gmail.com", "editor", policy)).toBeNull();
    expect(roleProblem("teen@gmail.com", "owner", policy)).toMatch(/Only Hack Club staff/);
    expect(roleProblem("b@hackclub.com", "owner", policy)).toBeNull();
    expect(roleProblem("not an email", "editor", policy)).toMatch(/email/);
  });

  it("lets non-staff remove only themselves", () => {
    expect(canRemove("teen@gmail.com", "Teen@gmail.com", policy)).toBe(true);
    expect(canRemove("teen@gmail.com", "other@gmail.com", policy)).toBe(false);
    expect(canRemove("a@hackclub.com", "other@gmail.com", policy)).toBe(true);
  });
});
