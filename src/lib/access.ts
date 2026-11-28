export type Role = "owner" | "editor";

export type Policy = { staffDomains: string[]; adminEmails: string[] };

export const roleLabels: Record<Role, string> = { owner: "Owner", editor: "Organizer" };

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const normalizeEmail = (email: string) => email.trim().toLowerCase();
export const isEmail = (email: string) => emailPattern.test(email) && email.length <= 254;

export function isAdminEmail(email: string | null | undefined, policy: Policy) {
  return !!email && policy.adminEmails.includes(normalizeEmail(email));
}

export function isStaffEmail(email: string | null | undefined, policy: Policy) {
  if (!email) return false;
  if (isAdminEmail(email, policy)) return true;
  const domain = normalizeEmail(email).split("@")[1];
  return !!domain && policy.staffDomains.includes(domain);
}

export const canCreateTrackers = (email: string, policy: Policy) => isStaffEmail(email, policy);

export const canManagePeople = (callerEmail: string, policy: Policy) => isStaffEmail(callerEmail, policy);

export function roleProblem(email: string, role: Role, policy: Policy): string | null {
  if (!isEmail(email)) return "That doesn't look like an email address.";
  if (role === "owner" && !isStaffEmail(email, policy)) return "Only Hack Club staff can be owners. Add them as an organizer.";
  return null;
}

export function canRemove(callerEmail: string, targetEmail: string, policy: Policy) {
  return canManagePeople(callerEmail, policy) || normalizeEmail(callerEmail) === normalizeEmail(targetEmail);
}
