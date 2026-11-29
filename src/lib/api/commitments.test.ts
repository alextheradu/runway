import { eq } from "drizzle-orm";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { afterAll, expect, test, vi } from "vitest";
import { POST } from "@/app/api/v1/commitments/route";
import { PATCH } from "@/app/api/v1/commitments/[id]/route";
import { rollupCategories } from "../budget";
import { categories, commitments, db, trackers } from "../db";
import { createApiKey } from "./keys";

const { pg, testDb } = await vi.hoisted(async () => {
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const pg = new PGlite();
  return { pg, testDb: drizzle({ client: pg }) };
});

vi.mock("server-only", () => ({}));
vi.mock("../db", async () => ({ ...await import("../db/schema"), db: testDb }));

afterAll(() => pg.close());

test("assigns API shop orders to the Shop budget line and backfills existing orders", async () => {
  const migrations = readMigrationFiles({ migrationsFolder: "drizzle" });
  const backfill = migrations.findIndex(({ sql }) => sql[0].startsWith("INSERT INTO categories (tracker_id, name, sort_order)"));
  expect(backfill).toBeGreaterThan(0);
  for (const migration of migrations.slice(0, backfill)) {
    for (const statement of migration.sql) await pg.exec(statement);
  }

  // Raw SQL: the schema object has columns from later migrations that don't exist yet.
  const seeded = await pg.query<{ id: string }>(
    "INSERT INTO trackers (name, slug, hcb_slug) VALUES ('Contd', 'contd', 'contd'), ('Legacy', 'legacy', 'legacy'), ('New', 'new', 'new') RETURNING id",
  );
  const [contdId, legacyId, newId] = seeded.rows.map((row) => row.id);
  const contd = { id: contdId };
  const legacyTracker = { id: legacyId };
  const [shop, shipping] = await db.insert(categories).values([
    { trackerId: contd.id, name: "shop", allocatedCents: 20_000 },
    { trackerId: contd.id, name: "Shipping" },
  ]).returning();
  await db.insert(commitments).values([
    { trackerId: contd.id, externalId: "old", createdByEmail: "api", kind: "shop", title: "Old order", unitCents: 500 },
    { trackerId: contd.id, externalId: "assigned", createdByEmail: "api", kind: "shop", title: "Assigned order", unitCents: 1200, categoryId: shipping.id },
    { trackerId: legacyTracker.id, externalId: "legacy", createdByEmail: "api", kind: "shop", title: "Legacy order", unitCents: 2500 },
    { trackerId: contd.id, kind: "shop", title: "Manual order", unitCents: 300 },
  ]);
  for (const migration of migrations.slice(backfill)) {
    for (const statement of migration.sql) await pg.exec(statement);
  }
  const load = async (id: string) => (await db.select().from(trackers).where(eq(trackers.id, id)))[0];
  const [contdTracker, newTracker] = [await load(contdId), await load(newId)];

  const migrated = await db.select().from(commitments);
  expect(migrated.find((row) => row.externalId === "old")?.categoryId).toBe(shop.id);
  expect(migrated.find((row) => row.externalId === "assigned")?.categoryId).toBe(shipping.id);
  expect(migrated.find((row) => row.title === "Manual order")?.categoryId).toBeNull();
  const [legacyShop] = await db.select().from(categories).where(eq(categories.trackerId, legacyTracker.id));
  expect(legacyShop.name).toBe("Shop");
  expect(migrated.find((row) => row.externalId === "legacy")?.categoryId).toBe(legacyShop.id);

  const key = await createApiKey(contd.id, "Contd sync", "test@example.test");
  const request = (method: string, body: object, token = key) => new Request("http://localhost/api/v1/commitments", {
    method, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  const order = { id: "incoming", title: "Robot kit", amountCents: 8_000, kind: "shop" };
  const created = await POST(request("POST", order));
  expect(created.status).toBe(201);
  expect(await created.json()).toMatchObject({ id: order.id, kind: "shop", categoryId: shop.id });
  const assigned = await POST(request("POST", { ...order, id: "assigned" }));
  expect(await assigned.json()).toMatchObject({ categoryId: shipping.id });
  const external = await POST(request("POST", { ...order, id: "external", kind: "external" }));
  expect(await external.json()).toMatchObject({ categoryId: null });
  const reviewerOrders = await Promise.all(["reviewer-a", "reviewer-b"].map((id) =>
    POST(request("POST", { ...order, id, budgetLine: " Reviewer pay " }))));
  const [reviewerLine] = await db.select().from(categories).where(eq(categories.name, "Reviewer pay"));
  expect(reviewerLine.trackerId).toBe(contd.id);
  for (const response of reviewerOrders) expect(await response.json()).toMatchObject({ kind: "shop", categoryId: reviewerLine.id });
  const shippingLine = await POST(request("POST", { ...order, id: "shipping-line", kind: "other", budgetLine: "SHIPPING" }));
  expect(await shippingLine.json()).toMatchObject({ categoryId: shipping.id });

  const spending = async () => rollupCategories(contdTracker, [shop, shipping], [],
    await db.select().from(commitments).where(eq(commitments.trackerId, contd.id)), [], "2026-11-27")
    .find((line) => line.categoryId === shop.id)?.openCents;
  expect(await spending()).toBe(8_500);
  const paid = await PATCH(request("PATCH", { status: "paid" }), { params: Promise.resolve({ id: order.id }) });
  expect(paid.status).toBe(200);
  expect((await db.select().from(commitments).where(eq(commitments.externalId, order.id)))[0])
    .toMatchObject({ categoryId: shop.id, status: "paid" });
  expect(await spending()).toBe(500);

  const newKey = await createApiKey(newTracker.id, "New sync", "test@example.test");
  const firstOrders = await Promise.all(["first", "second"].map((id) => POST(request("POST", { ...order, id }, newKey))));
  const newLines = await db.select().from(categories).where(eq(categories.trackerId, newTracker.id));
  expect(newLines).toHaveLength(1);
  expect(newLines[0].name).toBe("Shop");
  for (const response of firstOrders) {
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({ categoryId: newLines[0].id });
  }
});
