import { and, eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { db, projectEvents, projects, trackerMembers, trackers, users } from "./db";
import { clearShipsProjects, syncShips } from "./shipsSync";
import { listMembers } from "./trackers";

const { pg, testDb } = await vi.hoisted(async () => {
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const pg = new PGlite();
  return { pg, testDb: drizzle({ client: pg }) };
});

vi.mock("server-only", () => ({}));
vi.mock("./auth/session", () => ({}));
vi.mock("./db", async () => ({ ...(await import("./db/schema")), db: testDb }));

const entry = (id: string, ysws: string, hours: number | string) => ({
  id,
  ysws,
  approved_at: 1795392000,
  code_url: `https://github.com/kid/${id}`,
  demo_url: "null",
  github_username: "kid",
  display_name: "null",
  slack_id: "U123ABCD",
  hours,
});
let feed: unknown[] = [];
vi.stubGlobal("fetch", async () => new Response(JSON.stringify(feed), { status: 200 }));

beforeAll(() => migrate(testDb, { migrationsFolder: "drizzle" }));
afterAll(() => pg.close());

test("imports one program's ships as approved projects and keeps API-set statuses", async () => {
  const [tracker] = await db.insert(trackers).values({ name: "Terra", slug: "terra", hcbSlug: "terra", shipsYsws: "terra" }).returning();
  feed = [entry("rec1", "Terra", 10), entry("rec2", "Terra", "null"), entry("rec3", "Other", 50)];

  expect(await syncShips(tracker)).toEqual({ added: 2 });
  const rows = await db.select().from(projects).where(eq(projects.trackerId, tracker.id));
  expect(rows.map((row) => row.externalId).sort()).toEqual(["ships:rec1", "ships:rec2"]);
  expect(rows.find((row) => row.externalId === "ships:rec1")).toMatchObject({
    status: "approved",
    approvedSeconds: 36_000,
    title: "rec1",
    url: "https://github.com/kid/rec1",
    author: "kid",
    authorSlackId: "U123ABCD",
  });

  // Payout recorded through the API, hours corrected in Unified, then a re-sync.
  await db.update(projects).set({ status: "paid_out" }).where(eq(projects.externalId, "ships:rec1"));
  feed = [entry("rec1", "Terra", 12), entry("rec2", "Terra", 3)];
  // The feed is cached in memory, so bypass it by re-importing the module.
  vi.resetModules();
  const fresh = await import("./shipsSync");
  expect(await fresh.syncShips(tracker)).toEqual({ added: 0 });

  const [rec1] = await db.select().from(projects).where(and(eq(projects.trackerId, tracker.id), eq(projects.externalId, "ships:rec1")));
  expect(rec1).toMatchObject({ status: "paid_out", approvedSeconds: 43_200 });
  const events = await db.select().from(projectEvents).where(eq(projectEvents.trackerId, tracker.id));
  expect(events.map((event) => event.key).sort()).toEqual(["ships:rec1:approved", "ships:rec2:approved"]);

  // Entries that age out of Ships' window are kept.
  feed = [];
  vi.resetModules();
  await (await import("./shipsSync")).syncShips(tracker);
  expect(await db.select().from(projects).where(eq(projects.trackerId, tracker.id))).toHaveLength(2);

  // Members pick up the Slack ID of whoever signed in with that email.
  await db.insert(trackerMembers).values([
    { trackerId: tracker.id, email: "kid@example.test", role: "owner" },
    { trackerId: tracker.id, email: "new@example.test" },
  ]);
  await db.insert(users).values([
    { hcaId: "a", email: "Kid@example.test", name: "Kid", slackId: "U999ZZZZ" },
    { hcaId: "b", email: "kid@example.test", name: "Kid again", slackId: null },
  ]);
  expect(await listMembers(tracker.id)).toEqual([
    { email: "kid@example.test", role: "owner", name: expect.any(String), slackId: "U999ZZZZ" },
    { email: "new@example.test", role: "editor", name: null, slackId: null },
  ]);

  await clearShipsProjects(tracker.id);
  expect(await db.select().from(projects).where(eq(projects.trackerId, tracker.id))).toHaveLength(0);
  expect(await db.select().from(projectEvents).where(eq(projectEvents.trackerId, tracker.id))).toHaveLength(0);
});
