/** The first things a new tracker needs before its numbers can be trusted, worked out from what's already saved. */

export type SetupInput = {
  categories: number;
  rules: number;
  /** Money going out that no rule or manual pick has put on a budget line. */
  uncategorizedOut: number;
  projects: number;
  commitments: number;
  members: number;
  endsOn: string | null;
  shipsYsws: string | null;
  currencyName: string | null;
};

export type SetupStep = {
  key: string;
  title: string;
  body: string;
  /** Path under the tracker, like "/budget". */
  href: string;
  done: boolean;
  optional?: boolean;
};

export function setupSteps(input: SetupInput): SetupStep[] {
  return [
    {
      key: "lines",
      title: "Add budget lines",
      body: "Split the money into buckets like Shop, Prizes and Events.",
      href: "/budget",
      done: input.categories > 0,
    },
    {
      key: "rules",
      title: "Sort spending into lines",
      body: "Pick a line on a few ledger rows, then turn them into rules so the rest sort themselves.",
      href: "/ledger?dir=out&line=none",
      done: input.rules > 0 || (input.categories > 0 && input.uncategorizedOut === 0),
    },
    {
      key: "dates",
      title: "Set the program end date",
      body: "So runway can tell you what's left when the program ends.",
      href: "/settings#general",
      done: !!input.endsOn,
    },
    {
      key: "projects",
      title: "Bring in projects",
      body: "Import them from Ships or send them with the API, so WPS income is counted.",
      href: "/settings#income",
      done: input.projects > 0 || !!input.shipsYsws,
    },
    {
      key: "commitments",
      title: "Log what's promised",
      body: "Shop orders, prizes, travel: anything agreed but not paid yet, so it isn't counted as free.",
      href: "/commitments",
      done: input.commitments > 0,
    },
    {
      key: "currency",
      title: "Count your currency",
      body: "If your YSWS has its own currency, unspent coins are money you still owe.",
      href: "/settings#currency",
      done: !!input.currencyName,
      optional: true,
    },
    {
      key: "people",
      title: "Invite your team",
      body: "Add organizers and reviewers so they can see the budget too.",
      href: "/settings#people",
      done: input.members > 1,
      optional: true,
    },
  ];
}

/** Setup is finished once every step that isn't optional is done. */
export const setupFinished = (steps: SetupStep[]) => steps.every((step) => step.done || step.optional);

/** Cookie that hides the checklist on one tracker for whoever dismissed it. */
export const setupCookie = (trackerId: string) => `setup-hidden-${trackerId}`;
