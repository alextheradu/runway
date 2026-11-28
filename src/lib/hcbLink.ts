const hcbHosts = new Set(["hcb.hackclub.com", "bank.hackclub.com"]);
const slugPattern = /^[a-z0-9][a-z0-9-_]*$/i;

export function parseHcbSlug(input: string): string | null {
  const text = input.trim();
  if (!text) return null;
  if (slugPattern.test(text)) return text.toLowerCase();

  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
  if (!hcbHosts.has(url.hostname.toLowerCase())) return null;

  const parts = url.pathname.split("/").filter(Boolean);
  const apiIndex = parts.indexOf("organizations");
  const slug = apiIndex >= 0 ? parts[apiIndex + 1] : parts[0];
  if (!slug) return null;
  const cleaned = slug.replace(/\.json$/i, "");
  return slugPattern.test(cleaned) ? cleaned.toLowerCase() : null;
}
