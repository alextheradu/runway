import type { Metadata } from "next";
import { asc, eq } from "drizzle-orm";
import { apiKeys, db } from "@/lib/db";
import { appUrl } from "@/lib/env";
import { getTrackerOr404 } from "@/lib/trackers";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { Table } from "@/components/ui/Table";
import { agentPrompt } from "@/lib/api/agentPrompt";
import { CopyPrompt } from "@/components/api/CopyPrompt";
import { DeleteKey, KeyForm } from "@/components/api/KeyForm";
import styles from "@/components/api/api.module.css";

export const metadata: Metadata = { title: "API" };

// Navigating between tracker pages keeps the current page on screen until the next one is ready,
// instead of flashing a skeleton. That is a blocking navigation on purpose, so skip the instant check.
export const instant = false;

const shortDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" });

export default function ApiPage({ params }: PageProps<"/t/[slug]/api-keys">) {
  return <Api params={params} />;
}

async function Api({ params }: { params: PageProps<"/t/[slug]/api-keys">["params"] }) {
  const { slug } = await params;
  const { tracker } = await getTrackerOr404(slug);
  const keys = await db.select().from(apiKeys).where(eq(apiKeys.trackerId, tracker.id)).orderBy(asc(apiKeys.createdAt));
  const base = `${appUrl()}/api/v1`;
  const prompt = agentPrompt({
    appUrl: appUrl(),
    trackerName: tracker.name,
    trackerSlug: tracker.slug,
    shipsYsws: tracker.shipsYsws,
    currencyName: tracker.currencyName,
    unitValueMicros: tracker.unitValueMicros,
  });
  const auth = `-H "Authorization: Bearer $RUNWAY_KEY" -H "Content-Type: application/json"`;

  const endpoints = [
    {
      method: "POST",
      path: "/events",
      about: "Approved, paid out, recalled, or fined. `key` makes retries safe.",
      example: `curl -X POST ${base}/events ${auth} -d '{
  "type": "paid_out",
  "project": { "id": "sub_123", "title": "Robot arm", "author": "Ana", "url": "https://github.com/…" },
  "hours": 12.5,
  "coins": 625,
  "key": "sub_123:paid_out"
}'`,
    },
    {
      method: "POST",
      path: "/events",
      about: "Recall (Unified rejected it, fraud). Its WPS income stops counting.",
      example: `curl -X POST ${base}/events ${auth} -d '{ "type": "recalled", "project": { "id": "sub_123" }, "reason": "fraud" }'`,
    },
    {
      method: "POST",
      path: "/events",
      about: "Fine. Held back from free money until the HCB transfer to Fines shows up.",
      example: `curl -X POST ${base}/events ${auth} -d '{ "type": "fined", "amount": 8.09, "project": { "id": "sub_123" } }'`,
    },
    {
      method: "PUT",
      path: "/currency",
      about: "Currency participants hold right now (earned, not spent).",
      example: `curl -X PUT ${base}/currency ${auth} -d '{ "outstanding": 12500, "unitValue": 0.1 }'`,
    },
    {
      method: "POST",
      path: "/commitments",
      about: "Shop order or purchase. Upserts by your `id`. PATCH /commitments/:id with a status when it ships.",
      example: `curl -X POST ${base}/commitments ${auth} -d '{ "id": "order_42", "title": "Pi 5 for Ana", "amount": 80, "kind": "shop" }'
curl -X PATCH ${base}/commitments/order_42 ${auth} -d '{ "status": "paid" }'`,
    },
    {
      method: "GET",
      path: "/summary",
      about: "Free, held, WPS, earned, received, expected. Also GET /projects and /events.",
      example: `curl ${base}/summary -H "Authorization: Bearer $RUNWAY_KEY"`,
    },
  ];

  return (
    <>
      <PageHeader title="API" />
      <div className="stack">
        <Panel
          title="Set up with AI"
          hint="A prompt that connects your YSWS's code to this tracker."
          action={<CopyPrompt prompt={prompt} />}
        >
          <ol className={styles.steps}>
            <li>Open Claude Code, Codex or Cursor in your YSWS&apos;s repo.</li>
            <li>Paste the prompt and press enter.</li>
            <li>It ends with what&apos;s left for you: make a key below and set it as <code>RUNWAY_KEY</code>.</li>
          </ol>
          <details className={styles.prompt}>
            <summary>Read the prompt</summary>
            <pre className={styles.code}>{prompt}</pre>
          </details>
        </Panel>

        <Panel title="Keys">
          <KeyForm trackerId={tracker.id} />
          {keys.length > 0 ? (
            <Table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Key</th>
                  <th>Created</th>
                  <th>Last used</th>
                  <th>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {keys.map((key) => (
                  <tr key={key.id}>
                    <td>{key.name}</td>
                    <td className={styles.mono}>{key.prefix}…</td>
                    <td>{shortDate.format(key.createdAt)}</td>
                    <td>{key.lastUsedAt ? shortDate.format(key.lastUsedAt) : "—"}</td>
                    <td>
                      <DeleteKey trackerId={tracker.id} keyId={key.id} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : (
            <EmptyState title="No keys" />
          )}
        </Panel>

        <Panel title="Endpoints" hint={base}>
          <div className={styles.endpoints}>
            {endpoints.map((endpoint, index) => (
              <section key={index} className={styles.endpoint}>
                <h3>
                  <span className={styles.method}>{endpoint.method}</span>
                  {endpoint.path}
                </h3>
                <p>{endpoint.about}</p>
                <pre className={styles.code}>{endpoint.example}</pre>
              </section>
            ))}
          </div>
        </Panel>
      </div>
    </>
  );
}
