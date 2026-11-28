import { parseDollars } from "../money";

export type ActionState = { error?: string; message?: string; at?: number } | null;

export const failed = (error: string): ActionState => ({ error, at: Date.now() });
export const done = (message?: string): ActionState => ({ message, at: Date.now() });

export const text = (formData: FormData, name: string, max = 200) =>
  String(formData.get(name) ?? "")
    .trim()
    .slice(0, max);

export const optionalText = (formData: FormData, name: string, max = 2000) => text(formData, name, max) || null;

export function money(formData: FormData, name: string, { allowEmpty = false, allowNegative = false } = {}) {
  const raw = text(formData, name);
  if (!raw && allowEmpty) return 0;
  const cents = parseDollars(raw);
  if (cents === null || (!allowNegative && cents < 0)) return null;
  return cents;
}

export function wholeNumber(formData: FormData, name: string, { min = 0, max = 1_000_000_000_000 } = {}) {
  const raw = text(formData, name).replace(/[,\s_]/g, "");
  if (!raw) return min === 0 ? 0 : null;
  if (!/^\d+$/.test(raw)) return null;
  const value = Number(raw);
  return value >= min && value <= max && Number.isSafeInteger(value) ? value : null;
}

export function isoDate(formData: FormData, name: string) {
  const raw = text(formData, name);
  return /^\d{4}-\d{2}-\d{2}$/.test(raw) && !Number.isNaN(Date.parse(raw)) ? raw : null;
}

export function oneOf<T extends string>(formData: FormData, name: string, options: readonly T[], fallback: T): T {
  const raw = text(formData, name) as T;
  return options.includes(raw) ? raw : fallback;
}

export const slugify = (value: string) =>
  value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 40)
    .replace(/^-|-$/g, "") || "ysws";
