const isDevelopment = process.env.NODE_ENV === "development";

export const useDevelopmentLogin = isDevelopment && !process.env.HCA_CLIENT_ID;

export const developmentUser = {
  hcaId: "dev-user",
  email: "orpheus@hackclub.com",
  name: "Orpheus (dev)",
};

export function requireEnv(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

export const appUrl = () => (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");

const list = (value: string | undefined) =>
  (value ?? "")
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);

export const accessPolicy = () => ({
  staffDomains: list(process.env.STAFF_EMAIL_DOMAINS ?? "hackclub.com").map((domain) => domain.replace(/^@/, "")),
  adminEmails: list(process.env.ADMIN_EMAILS),
});
