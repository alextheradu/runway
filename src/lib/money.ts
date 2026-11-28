const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const wholeDollars = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

export function formatCents(cents: number, options: { whole?: boolean; signed?: boolean } = {}) {
  const format = options.whole ? wholeDollars : dollars;
  const text = format.format(Math.abs(cents) / 100);
  if (cents < 0) return `−${text}`;
  if (options.signed && cents > 0) return `+${text}`;
  return text;
}

export function parseDollars(input: string | null | undefined): number | null {
  if (input == null) return null;
  const cleaned = input.trim().replace(/[$,\s]/g, "").replace(/^−/, "-");
  if (!/^-?\d+(\.\d{0,2})?$|^-?\.\d{1,2}$/.test(cleaned)) return null;
  const negative = cleaned.startsWith("-");
  const [whole, fraction = ""] = cleaned.replace("-", "").split(".");
  const cents = Number(whole || "0") * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(cents)) return null;
  return negative ? -cents : cents;
}

export const centsToInput = (cents: number) => (cents / 100).toFixed(2);

const microsPerCent = 10_000;

export const unitsToCents = (units: number, unitValueMicros: number) =>
  Math.round((units * unitValueMicros) / microsPerCent);

export function parseUnitValue(input: string | null | undefined): number | null {
  if (input == null) return null;
  const cleaned = input.trim().replace(/[$,\s]/g, "");
  if (!/^\d*(\.\d{0,6})?$/.test(cleaned) || cleaned === "" || cleaned === ".") return null;
  const [whole, fraction = ""] = cleaned.split(".");
  return Number(whole || "0") * 1_000_000 + Number(fraction.padEnd(6, "0"));
}

export function formatUnitValue(micros: number) {
  const value = micros / 1_000_000;
  return `$${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 6 })}`;
}

export const formatNumber = (value: number) => value.toLocaleString("en-US");
