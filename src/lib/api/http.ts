import "server-only";
import type { Tracker } from "../db";
import { trackerFromRequest } from "./keys";

export const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export const problem = (status: number, error: string) => json({ error }, status);

export async function withTracker(
  request: Request,
  handler: (tracker: Tracker, body: Record<string, unknown>) => Promise<Response>,
) {
  const tracker = await trackerFromRequest(request);
  if (!tracker) return problem(401, "Send a tracker API key as `Authorization: Bearer rw_…`.");
  let body: Record<string, unknown> = {};
  if (request.method !== "GET" && request.method !== "DELETE") {
    try {
      const parsed = await request.json();
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return problem(400, "Body must be a JSON object.");
      body = parsed as Record<string, unknown>;
    } catch {
      return problem(400, "Body must be JSON.");
    }
  }
  return handler(tracker, body);
}

export class InputError extends Error {}

export function optionalString(value: unknown, name: string, max = 500) {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "string") throw new InputError(`\`${name}\` must be a string.`);
  const trimmed = value.trim();
  if (trimmed.length > max) throw new InputError(`\`${name}\` is longer than ${max} characters.`);
  return trimmed || undefined;
}

export function optionalNumber(value: unknown, name: string, { min = 0, max = 1e12 } = {}) {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max)
    throw new InputError(`\`${name}\` must be a number from ${min} to ${max}.`);
  return value;
}

export function optionalDate(value: unknown, name: string) {
  const text = optionalString(value, name, 40);
  if (!text) return undefined;
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) throw new InputError(`\`${name}\` must be an ISO 8601 date.`);
  return date;
}

export function readSeconds(body: Record<string, unknown>) {
  const seconds = optionalNumber(body.seconds, "seconds", { max: 10_000_000 });
  const hours = optionalNumber(body.hours, "hours", { max: 2_500 });
  if (seconds !== undefined) return Math.round(seconds);
  if (hours !== undefined) return Math.round(hours * 3600);
  return undefined;
}

export function readCents(body: Record<string, unknown>, name = "amount") {
  const cents = optionalNumber(body[`${name}Cents`], `${name}Cents`, { max: 1e11 });
  const dollars = optionalNumber(body[name], name, { max: 1e9 });
  if (cents !== undefined) return Math.round(cents);
  if (dollars !== undefined) return Math.round(dollars * 100);
  return undefined;
}

export async function handleInput(run: () => Promise<Response>) {
  try {
    return await run();
  } catch (error) {
    if (error instanceof InputError) return problem(400, error.message);
    throw error;
  }
}
