import { readMigrationFiles } from "drizzle-orm/migrator";
import { afterAll, expect, test, vi } from "vitest";
import { loadAdminData } from "./admin";
import { db, sessions, trackerMembers, trackers, users } from "./db";

const { pg, testDb } = await vi.hoisted(async () => {
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const pg = new PGlite();
  return { pg, testDb: drizzle({ client: pg }) };
});

vi.mock("server-only", () => ({}));
vi.mock("./db", async () => ({ ...await import("./db/schema"), db: testDb }));

afterAll(() => pg.close());

test("counts each user's live sessions and trackers", async () => {
  for (const migration of readMigrationFiles({ migrationsFolder: "drizzle" })) {
    for (const statement of migration.sql) await pg.exec(statement);
  }
  const [ada, bob] = await db.insert(users).values([{ hcaId: "ada", email: "Ada@Example.test" }, { hcaId: "bob", email: "bob@example.test" }]).returning();
  const [contd, other] = await db.insert(trackers).values([
    { name: "Contd", slug: "contd", hcbSlug: "contd" },
    { name: "Other", slug: "other", hcbSlug: "other" },
  ]).returning();
  await db.insert(trackerMembers).values([
    { trackerId: contd.id, email: "ada@example.test" },
    { trackerId: other.id, email: "ada@example.test" },
    { trackerId: contd.id, email: "invitee@example.test" },
  ]);
  const hour = 60 * 60 * 1000;
  await db.insert(sessions).values([
    { id: "live", userId: ada.id, expiresAt: new Date(Date.now() + hour) },
    { id: "expired", userId: ada.id, expiresAt: new Date(Date.now() - hour) },
  ]);

  const data = await loadAdminData();
  const row = (id: string) => data.users.find((user) => user.id === id);
  expect(row(ada.id)).toMatchObject({ sessions: 1, trackers: 2 });
  expect(row(bob.id)).toMatchObject({ sessions: 0, trackers: 0 });
  expect(data.invites.map((invite) => invite.email)).toEqual(["invitee@example.test"]);
  expect(data.liveSessions).toBe(1);
});
