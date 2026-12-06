/** The prompt a tracker's API page hands to a coding agent, to wire a YSWS's own codebase up to runway. */

export type AgentPromptInput = {
  /** The app's origin, like https://runway.example.com (no trailing slash). */
  appUrl: string;
  trackerName: string;
  trackerSlug: string;
  /** Set when the tracker already imports approved projects from Ships. */
  shipsYsws: string | null;
  currencyName: string | null;
  unitValueMicros: number;
};

export function agentPrompt(input: AgentPromptInput) {
  const base = `${input.appUrl}/api/v1`;
  const keysPage = `${input.appUrl}/t/${input.trackerSlug}/api-keys`;
  const settingsPage = `${input.appUrl}/t/${input.trackerSlug}/settings`;
  const unitValue = input.unitValueMicros / 1_000_000;

  const projects = input.shipsYsws
    ? `This tracker ALREADY imports approved projects from Ships (program "${input.shipsYsws}"), stored with ids like
\`ships:<Airtable record id>\`. So:
- Do NOT send \`approved\` events. Every project would count twice.
- Send \`paid_out\` and \`recalled\` only if this codebase stores each project's Unified YSWS DB Airtable record id
  (\`rec…\`). Use \`"project": { "id": "ships:rec…" }\` so the event lands on the imported project.
- If the codebase does not store that id, skip project events entirely and say so in the finishing instructions.
- \`fined\` events are still fine to send.`
    : `This tracker does not import from Ships, so this codebase is the only source of projects. Send all four event
types. (If a human later turns on "Import from Ships" in runway's settings, the \`approved\` events must be removed, or
projects count twice. Mention this in the finishing instructions.)`;

  const currency = input.currencyName
    ? `The tracker's currency is already set up as "${input.currencyName}"${unitValue > 0 ? ` worth $${unitValue} each` : ""}. Send only
\`outstanding\`; leave \`unitValue\` out so you don't overwrite what the humans chose.`
    : `The tracker has no currency value set yet. If this codebase defines what one unit is worth in dollars, send it as
\`unitValue\`. If it doesn't, send only \`outstanding\` and tell the human to set the value at ${settingsPage}.`;

  return `# Connect this YSWS to runway

You are working inside the codebase of a Hack Club YSWS (You Ship, We Ship) program. Wire it up to **runway**, the
budget tracker for the "${input.trackerName}" program, so the program can't promise more money than it holds.

runway reads the program's HCB balance on its own. It needs this codebase to report three things:

1. **Project events**: a project was approved, paid out, recalled, or fined.
2. **Currency in circulation**: how much shop currency participants hold right now.
3. **Commitments**: shop orders and other purchases that are promised but not paid for yet.

Do all the work yourself, start to finish, without asking questions. If something is ambiguous, pick the most
reasonable reading, note it, and report it at the end. The one thing you can't do is create the API key; a human
does that last.

## Step 1: Learn this codebase

Before writing anything, find:

- Where a project or submission is **approved**, and where its approved hours are stored.
- Where a participant is **paid** for a project (currency granted to them).
- Where an approved project is later **rejected, revoked, or flagged as fraud**.
- Where **fines** or clawbacks are issued, if anywhere.
- How **currency balances** are stored, and how to total every participant's unspent balance.
- Where **shop orders** are created, fulfilled or shipped, and cancelled or refunded.
- How the project does outbound HTTP, background jobs, env vars, logging, and tests. Follow those conventions.

Some programs won't have all of these. Wire up what exists and skip the rest.

## Step 2: Configuration

Read two environment variables:

- \`RUNWAY_URL\`, default \`${base}\`
- \`RUNWAY_KEY\`, the API key (starts with \`rw_\`). A secret. Never hardcode it, log it, or commit it.

Add both to the project's env example file and env validation, if it has them. When \`RUNWAY_KEY\` is not set, every
runway call must be a silent no-op, so local development and tests work without it.

## Step 3: A small runway client

Write one module in this codebase's language and style, using the HTTP client it already uses. Rules:

- Every request sends \`Authorization: Bearer $RUNWAY_KEY\` and \`Content-Type: application/json\`.
- **runway must never break the YSWS.** Calls run after the local database change has committed, with a short
  timeout (about 5 seconds). A failure is logged and swallowed, never shown to a participant, never rolls anything
  back. If the codebase has a job queue, send through it with retries. Otherwise fire and forget.
- Errors come back as \`{ "error": "message" }\` with status 400 (bad input), 401 (bad key) or 404. Log the message.
- Money fields are dollars (\`amount\`) unless the name ends in \`Cents\`.

## Step 4: Project events

\`POST ${base}/events\`

\`\`\`json
{
  "type": "approved",
  "project": { "id": "sub_123", "title": "Robot arm", "author": "Ana", "url": "https://github.com/…", "slackId": "U01ABCDEF" },
  "hours": 12.5,
  "coins": 625,
  "reason": "optional note",
  "at": "2026-01-31T12:00:00Z",
  "key": "sub_123:approved"
}
\`\`\`

- \`type\`: \`approved\`, \`paid_out\`, \`recalled\`, or \`fined\`.
- \`project.id\` is this codebase's own stable id for the project. Always the same id for the same project. Required
  for everything except \`fined\`. The other \`project\` fields are optional but send what you have; \`slackId\` must
  look like \`U01ABCDEF\`.
- \`hours\` is the project's **total** approved hours, not a change. It replaces the previous value. Required the
  first time a project is approved or paid out. (\`seconds\` works too.) If hours are re-reviewed later, send
  \`approved\` again with the new total and a new \`key\`.
- \`approved\`: the project passed review. Its hours start counting as income (1 weighted project = 10 hours).
- \`paid_out\`: the participant received their currency. Send \`coins\` with how much they got.
- \`recalled\`: an approved project was rejected after the fact. Send a \`reason\`. Its income stops counting.
- \`fined\`: the program owes a fine. Needs \`amount\` in dollars. \`project\` is optional.
- \`key\` makes retries safe: a repeated key changes nothing and returns 200 with \`"replayed": true\`. Always send
  one, built from stable ids, like \`<project id>:approved\`.
- \`at\` is when it happened (ISO 8601). Leave it out for live events; set it when backfilling.

${projects}

## Step 5: Currency in circulation

\`PUT ${base}/currency\`

\`\`\`json
{ "outstanding": 12500, "unitValue": 0.1 }
\`\`\`

- \`outstanding\` is a whole number: the sum of every participant's current unspent balance. Earned, not yet spent.
- \`unitValue\` is what one unit is worth in dollars.
- This is a snapshot, not a change. Recompute the total and send it whenever balances move (payout, purchase,
  refund, manual adjustment). If the codebase has a scheduler, also send it every hour or so as a safety net.

${currency}

If the program has no shop currency, skip this step.

## Step 6: Commitments

When a shop order is placed, the program owes that item. Tell runway, so the money is held:

\`POST ${base}/commitments\` (upserts by \`id\`, so it is safe to resend)

\`\`\`json
{ "id": "order_42", "title": "Raspberry Pi 5 for Ana", "amount": 80, "kind": "shop" }
\`\`\`

- \`id\`: this codebase's stable order id. \`title\`: at most 140 characters.
- \`amount\`: what the order will really cost the program in **US dollars**, not its price in shop currency. Use the
  item's real cost if the codebase stores one. If it only has a currency price, use price × unit value, and say so
  in the finishing instructions.
- \`kind\`: \`shop\`, \`external\`, \`grant\`, \`shipping\`, or \`other\`. Shop orders are filed under the "Shop" budget line.
  Send \`"budgetLine": "Prizes"\` to use another line; it is created on first use.
- Optional: \`status\` (\`planned\`, \`committed\` (default), \`paid\`, \`cancelled\`), \`dueOn\` (\`YYYY-MM-DD\`), \`notes\`,
  \`refund\` (dollars expected back).

When the order's state changes:

\`PATCH ${base}/commitments/<id>\`

- \`{ "status": "paid" }\` once it is fulfilled or bought. The money has left HCB, so runway stops holding it.
- \`{ "status": "cancelled" }\` if the order is cancelled, rejected, or refunded to the participant.

URL-encode the id in the path. If the program has no shop, skip this step.

## Step 7: Backfill

Write a one-off script, in the place this codebase keeps scripts or tasks, that sends everything that already
exists: every approved, paid-out and recalled project (with \`at\` set to when it really happened), every open or
past shop order, then the current currency total. It must be safe to run twice: use the same \`key\` and \`id\`
values the live code uses. Go easy on the API (one request at a time is fine) and print a count at the end.

Don't run it. It needs the API key.

## Step 8: Check your work

- Run the project's type checker, linter and tests. Fix what you broke.
- Add tests for the client if the codebase has tests: the no-op without a key, and that a failing runway call
  doesn't throw.
- If \`RUNWAY_KEY\` happens to be set in your environment already, check it with \`GET ${base}/summary\`. Otherwise
  don't call the live API.
- Don't commit, push or deploy unless this project's own instructions tell you to.

## Step 9: Finishing instructions

End your final message with a section titled **"What you need to do"**, written for a human who hasn't read any
of the above. A numbered list, in this order:

1. Create an API key at ${keysPage} (name it after this program). It is shown once, so copy it right away.
2. Set \`RUNWAY_KEY\` to that key in production, naming the exact place this project keeps production env vars.
   Set \`RUNWAY_URL\` only if they want something other than the default.
3. Deploy.
4. Run the backfill, with the exact command.
5. Open ${input.appUrl}/t/${input.trackerSlug} and check that the projects, commitments and currency match.

After the list, add:

- **What's wired up**: each event, and the file and function it is sent from.
- **What isn't**: anything this codebase doesn't have (no shop, no fines, …) or that you couldn't connect, and why.
- **Guesses**: every assumption you made, most of all about dollar amounts and what counts as "approved".
`;
}
