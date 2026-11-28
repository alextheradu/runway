/**
 * Ships (ships.hackclub.com) mirrors the Unified YSWS database. Its public
 * `ysws_entries` endpoint returns approved projects for every program, but only
 * a rolling window (about the last 90 days), so a project dropping out of the
 * feed means it aged out, not that it was un-approved.
 */

const base = "https://ships.hackclub.com/api/v1";
const cacheMs = 10 * 60_000;
const timeoutMs = 45_000;

export class ShipsError extends Error {}

export type ShipsEntry = {
  id: string;
  ysws: string;
  approvedAt: Date | null;
  hours: number;
  codeUrl: string | null;
  demoUrl: string | null;
  description: string | null;
  githubUsername: string | null;
  displayName: string | null;
  slackId: string | null;
};

/** Ships sends missing values as null, "", or the literal string "null". */
function clean(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed && trimmed !== "null" ? trimmed : null;
}

function hoursOf(value: unknown) {
  const number = typeof value === "number" ? value : Number(clean(value) ?? NaN);
  return Number.isFinite(number) && number > 0 ? number : 0;
}

export function parseEntry(raw: unknown): ShipsEntry | null {
  if (!raw || typeof raw !== "object") return null;
  const item = raw as Record<string, unknown>;
  const id = clean(item.id);
  const ysws = clean(item.ysws);
  if (!id || !ysws) return null;
  const approvedAt = typeof item.approved_at === "number" ? new Date(item.approved_at * 1000) : null;
  return {
    id,
    ysws,
    approvedAt: approvedAt && !Number.isNaN(approvedAt.getTime()) ? approvedAt : null,
    hours: hoursOf(item.hours),
    codeUrl: clean(item.code_url),
    demoUrl: clean(item.demo_url),
    description: clean(item.description),
    githubUsername: clean(item.github_username),
    displayName: clean(item.display_name),
    slackId: clean(item.slack_id),
  };
}

export const sameProgram = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Ships has no project name, so use the repo name, then the description. */
export function entryTitle(entry: ShipsEntry) {
  const repo = entry.codeUrl?.match(/^https?:\/\/(?:www\.)?(?:github|gitlab)\.com\/[^/]+\/([^/?#]+)/i)?.[1];
  if (repo) return decodeURIComponent(repo.replace(/\.git$/i, ""));
  if (entry.description) return entry.description.length > 80 ? `${entry.description.slice(0, 79)}…` : entry.description;
  return null;
}

export const entryAuthor = (entry: ShipsEntry) => entry.displayName ?? entry.githubUsername ?? entry.slackId;

let entriesCache: { at: number; promise: Promise<ShipsEntry[]> } | null = null;

/** All entries in Ships' window. The feed is ~15MB, so one copy is shared by every tracker. */
export function fetchShipsEntries(): Promise<ShipsEntry[]> {
  if (entriesCache && Date.now() - entriesCache.at < cacheMs) return entriesCache.promise;
  const promise = getJson("/ysws_entries").then((body) => {
    if (!Array.isArray(body)) throw new ShipsError("Ships sent something unexpected.");
    return body.map(parseEntry).filter((entry): entry is ShipsEntry => entry !== null);
  });
  entriesCache = { at: Date.now(), promise };
  promise.catch(() => {
    if (entriesCache?.promise === promise) entriesCache = null;
  });
  return promise;
}

let statsCache: { at: number; promise: Promise<Record<string, number>> } | null = null;

/** Program name → all-time approved project count. */
export function fetchShipsPrograms(): Promise<Record<string, number>> {
  if (statsCache && Date.now() - statsCache.at < cacheMs) return statsCache.promise;
  const promise = getJson("/stats").then((body) => {
    const counts = (body as { projects_by_ysws?: unknown })?.projects_by_ysws;
    if (!counts || typeof counts !== "object") throw new ShipsError("Ships sent something unexpected.");
    return Object.fromEntries(
      Object.entries(counts as Record<string, unknown>).filter(
        (pair): pair is [string, number] => typeof pair[1] === "number" && !!clean(pair[0]),
      ),
    );
  });
  statsCache = { at: Date.now(), promise };
  promise.catch(() => {
    if (statsCache?.promise === promise) statsCache = null;
  });
  return promise;
}

async function getJson(path: string): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(`${base}${path}`, {
      headers: { accept: "application/json", "user-agent": "runway-budget-tracker" },
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    throw new ShipsError("Couldn't reach Ships. Try again in a minute.");
  }
  if (!response.ok) throw new ShipsError(`Ships answered ${response.status}. Try again in a minute.`);
  try {
    return await response.json();
  } catch {
    throw new ShipsError("Ships sent something unexpected.");
  }
}
