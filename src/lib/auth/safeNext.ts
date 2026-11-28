export const stateCookie = "runway_oauth_state";
export const nextCookie = "runway_oauth_next";
export const oauthCookiePath = "/auth";

const fallback = "/trackers";

export function safeNext(value: string | null | undefined) {
  if (!value || !value.startsWith("/") || /[\u0000-\u001f\u007f\\]/.test(value)) return fallback;
  try {
    const base = "http://safe-next.invalid";
    const url = new URL(value, base);
    if (url.origin !== base || url.pathname.startsWith("//")) return fallback;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}
