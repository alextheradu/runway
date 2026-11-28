import "server-only";


const base = () => (process.env.HCB_URL ?? "https://hcb.hackclub.com").replace(/\/$/, "");
export const perPage = 100;

export type HcbOrganization = {
  id: string;
  name: string;
  slug: string;
  logo: string | null;
  transparent: boolean;
  balances: { balance_cents: number; incoming_balance_cents: number; fee_balance_cents: number };
};

export type HcbTransaction = {
  id: string;
  amount_cents: number;
  memo: string | null;
  date: string;
  type: string | null;
  pending: boolean;
  user: { full_name: string } | null;
  tags: { label?: string; name?: string }[] | string[];
};

export class HcbError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function request(path: string) {
  const response = await fetch(`${base()}/api/v3${path}`, {
    headers: { Accept: "application/json", "User-Agent": "runway-budget-tracker" },
    cache: "no-store",
    signal: AbortSignal.timeout(30_000),
  });
  if (response.status === 404) {
    throw new HcbError(
      "HCB couldn't find that organization. Check the link, and make sure Transparency Mode is on in its HCB settings.",
      404,
    );
  }
  if (!response.ok) throw new HcbError(`HCB answered ${response.status}. Try again in a minute.`, response.status);
  return response;
}

export async function fetchOrganization(slug: string): Promise<HcbOrganization> {
  const response = await request(`/organizations/${encodeURIComponent(slug)}`);
  return (await response.json()) as HcbOrganization;
}

export async function fetchTransactionPage(slug: string, page: number) {
  const response = await request(
    `/organizations/${encodeURIComponent(slug)}/transactions?per_page=${perPage}&page=${page}`,
  );
  const totalPages = Number(response.headers.get("x-total-pages") ?? "0") || null;
  const items = (await response.json()) as HcbTransaction[];
  return { items, totalPages };
}

export const hcbOrgUrl = (slug: string) => `${base()}/${slug}`;

export function tagLabels(tags: HcbTransaction["tags"]): string[] {
  return tags
    .map((tag) => (typeof tag === "string" ? tag : (tag.label ?? tag.name ?? "")))
    .filter(Boolean);
}
