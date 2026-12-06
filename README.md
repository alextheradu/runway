# runway

Budget tracking for Hack Club YSWS programs, on top of HCB.

Link a YSWS's HCB org, send project events from your YSWS, and runway tells you what's actually free to spend:

```
free = HCB balance − committed − planned − currency in circulation − fines due − reserve
```

Below zero means the program has promised more than it holds and would go into debt.

## WPS income

- 1 weighted project (WPS) = 10 approved hours. HQ pays a rate per WPS (default **$85**, set per tracker).
- **Earned** = approved + paid-out projects' WPS × rate. Recalled projects stop counting.
- **Received** = HCB money in whose memo matches the income pattern (default `payouts clearinghouse`; HQ
  sends these about twice a week).
- **Expected** = earned − received. Negative means HQ paid for projects that were later recalled.
- **Fines**: HCB money out matching the fine pattern (default `to fines`) is paid. A fine reported through the
  API is *due*, and held back from free money, until a transfer for the same amount shows up.

## Pages

Overview · Projects (from the API, plus fines) · Commitments (shop orders, purchases, grants) · Ledger (HCB
transactions) · Budget (lines + memo rules) · Settings · API (keys + examples).

## API

Make a key on the tracker's **API** page, then send `Authorization: Bearer rw_…` to `/api/v1`:

| | |
|---|---|
| `POST /events` | `{ "type": "approved" \| "paid_out" \| "recalled" \| "fined", "project": { "id", "title", "author", "url", "slackId" }, "hours", "coins", "amount", "reason", "key", "at" }`. `key` makes retries safe. |
| `PUT /currency` | `{ "outstanding": 12500, "unitValue": 0.1 }`: currency participants hold right now. |
| `POST /commitments` | Upserts `{ "id", "title", "amount", "kind", "status" }` by your `id`. Shop orders default to the tracker's **Shop** budget line; send `"budgetLine": "Reviewer pay"` to file it under another line, created on first use. Optional fields include `dueOn`, `refund` (dollars coming back), or `repeats` (`daily`, `weekly`, `monthly`, or `yearly`) with `endsOn` for subscriptions. |
| `PATCH /commitments/:id` | `{ "status": "paid" }` when it ships, or `"cancelled"` (stops a repeating one). `{ "refunded": true }` once its refund lands. |
| `GET /summary`, `/projects`, `/events` | Read back the numbers. Money is in cents. |

### Set up with AI

The **API** page has a **Copy prompt** button. Paste it into a coding agent (Claude Code, Codex, Cursor) inside
your YSWS's repo: it finds where projects get approved, paid and recalled, where shop orders happen and where
balances live, wires them to the endpoints above, writes a backfill script, and ends with the steps left for
you (make a key, set `RUNWAY_KEY`, deploy, run the backfill). The prompt is built per tracker in
`src/lib/api/agentPrompt.ts` and never contains a key.

### No backend? Import from Ships

Set **Import from Ships** under Settings → WPS income to a program name (like `Terra`). Every sync pulls that
program's approved projects from [Ships](https://ships.hackclub.com/docs) (the Unified YSWS database) with their
approved hours, as `ships:<airtable id>` projects. Ships only shares about the last 90 days, so approvals older than
that never import; projects that age out of the feed are kept. Ships doesn't know about payouts or recalls, so send
those with `POST /events` using `"project": { "id": "ships:rec…" }` if you need them. Don't import from Ships *and*
send the same approvals through the API, or they count twice.

## Access

Sign-in is Hack Club Auth with a verified email. Who can do what:

| | Hack Club staff (`@hackclub.com`) | Everyone else |
|---|---|---|
| Sign in | yes | yes, sees only trackers they were added to |
| Create a tracker | yes | no |
| Log commitments, edit budget lines and settings | on trackers they're on | on trackers they're on |
| Add / remove people | on trackers they're on, any email | can only leave |
| Be an owner (delete the tracker) | yes | no |

Access is by email, so people can be added before they ever sign in. `STAFF_EMAIL_DOMAINS` sets which domains
count as staff. `ADMIN_EMAILS` lists exact addresses (any domain) that count as staff *and* can open, edit,
delete and manage people on every tracker, listed on it or not.

HCB data comes from the public v3 API, so the org needs **Transparency Mode** on. Syncs happen on page load when
the copy is more than 10 minutes old, or with the Sync button.

## Running it

```sh
npm install
npm run dev
```

No setup needed locally: without `DATABASE_URL`, `npm run dev` starts an embedded Postgres (PGlite) stored in
`.data/`, and without `HCA_CLIENT_ID` "Sign in" logs you in as a dev user. Delete `.data/` to start over.

## Deploying (Docker)

```sh
docker build \
  --build-arg NEXT_SERVER_ACTIONS_ENCRYPTION_KEY="$(cat action-key)" \
  -t runway .
docker run -p 3000:3000 \
  -e DATABASE_URL=postgres://… \
  -e APP_URL=https://runway.example.com \
  -e HCA_CLIENT_ID=… -e HCA_CLIENT_SECRET=… \
  runway
```

- Migrations run on boot (`src/instrumentation.ts`) before the server takes traffic.
- `GET /api/health` returns 200 once the app can reach Postgres; the image's `HEALTHCHECK` uses it.
- `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` is a build arg: generate it once (`openssl rand -base64 32`) and reuse
  it for every build, or forms open in someone's tab break after a deploy.
- At auth.hackclub.com, register `APP_URL/auth/callback` as the redirect URI.
- For a single host, point your deployment platform at the Dockerfile and set the env vars above.

### Dokploy on x86 and ARM64

GitHub Actions publishes a private `ghcr.io/alextheradu/runway-runtime` image for `linux/amd64` and `linux/arm64`.
After both builds succeed for the current `main` commit, it promotes the image to `:production` and triggers
Dokploy. Set the `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` and `DOKPLOY_DEPLOY_WEBHOOK` Actions secrets. Use the
Runway application's deploy webhook URL for the latter. The workflow verifies the registry denies anonymous
pulls before it uses the encryption key.

Set the Dokploy **Docker** source to `ghcr.io/alextheradu/runway-runtime:production` with GHCR pull credentials and
enable **Auto Deploy**. Each Swarm node pulls the image variant for its CPU. Keep two replicas with a maximum
of one per node to place one on each server. Both replicas need the same `DATABASE_URL`.
In **Swarm Settings**, set **Update Config** and **Rollback Config** to **Stop First** with parallelism 1.
Each task then frees its node's slot before its replacement starts. Set the update failure action to **Rollback**.

The workflow checks `/api/health` and verifies that the `data-dpl-id` attribute on the live homepage matches the
published commit. The workflow summary also records the immutable image digest for a manual rollback.

## Development

- `npm test` runs the money math tests (`src/lib/*.test.ts`).
- `npm run db:generate` after changing `src/lib/db/schema.ts`.
- Money is integer cents everywhere; currency values are micro-dollars so sub-cent rates stay exact.
- Next.js 16 with Cache Components: pages read the session inside `<Suspense>`.

Design borrows ari's layout (sidebar, dense tables, light/dark tokens) and cont.d's sticker details (charcoal,
Hack Club red, 2px borders, hard offset shadows, springy hover).
