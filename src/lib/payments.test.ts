import { eq } from "drizzle-orm";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { afterAll, expect, test, vi } from "vitest";
import { linkPayment, saveCommitment, setPaymentMatching, unlinkPayment } from "./actions/commitments";
import { commitmentHeld, withPayments } from "./budget";
import { commitments, db, trackers, transactions } from "./db";
import { linkPayments } from "./payments";

const { pg, testDb, access } = await vi.hoisted(async () => {
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const pg = new PGlite();
  return { pg, testDb: drizzle({ client: pg }), access: { tracker: { id: "", slug: "contd" }, user: { email: "test@example.test" } } };
});

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("./db", async () => ({ ...(await import("./db/schema")), db: testDb }));
vi.mock("./trackers", () => ({ requireTrackerAccess: async () => access, categoryBelongs: async () => true }));

afterAll(() => pg.close());

test("a charge counts as paid once its HCB payment is linked, and later ones link themselves", async () => {
  for (const migration of readMigrationFiles({ migrationsFolder: "drizzle" })) {
    for (const statement of migration.sql) await pg.exec(statement);
  }
  const [tracker] = await db.insert(trackers).values({ name: "Contd", slug: "contd", hcbSlug: "contd" }).returning();
  access.tracker.id = tracker.id;
  const memo = "Transfer from contd to HQ Claude Clearinghouse";
  const [seat] = await db
    .insert(commitments)
    .values({ trackerId: tracker.id, title: "Claude Premium Seat for Alex", unitCents: 12_500, repeats: "monthly", dueOn: "2026-11-10", endsOn: "2027-01-31" })
    .returning();
  const [oneOff] = await db.insert(commitments).values({ trackerId: tracker.id, title: "Stickers", unitCents: 4_000 }).returning();
  const land = (id: string, date: string, amountCents = -12_500, text = memo) =>
    db.insert(transactions).values({ trackerId: tracker.id, id, date, amountCents, memo: text });
  await land("nov", "2026-11-11");
  await land("someone-else", "2026-11-11", -800);
  await land("deposit", "2026-11-12", 1_600);

  const held = async (today: string) => {
    const [row] = withPayments(
      await db.select().from(commitments).where(eq(commitments.id, seat.id)),
      await db.select().from(transactions),
    );
    return commitmentHeld(row, today);
  };
  const linkedTo = async (id: string) => (await db.select().from(transactions).where(eq(transactions.id, id)))[0].commitmentId;

  // Nothing is matched until someone links a payment by hand.
  expect(await linkPayments(tracker.id)).toBe(0);
  expect((await linkPayment(tracker.id, oneOff.id, "nov"))?.error).toMatch(/repeating/);
  expect((await linkPayment(tracker.id, seat.id, "deposit"))?.error).toMatch(/went out/);
  expect((await linkPayment(tracker.id, seat.id, "nov"))?.error).toBeUndefined();
  expect(await linkedTo("nov")).toBe(seat.id);
  expect((await db.select().from(commitments).where(eq(commitments.id, seat.id)))[0].matchMemo).toBe(memo);

  // December's charge is due on the 10th and lands on the 8th: sync links it, and it stops being held.
  expect(await held("2026-12-08")).toBe(25_000);
  await land("dec", "2026-12-08");
  await land("dec-other-seat", "2026-12-08", -800);
  expect(await linkPayments(tracker.id)).toBe(1);
  expect(await linkedTo("dec")).toBe(seat.id);
  expect(await linkedTo("dec-other-seat")).toBeNull();
  expect(await held("2026-12-08")).toBe(12_500);
  expect(await linkPayments(tracker.id)).toBe(0);

  // Unlinking stops the matching, so the next sync doesn't link it right back.
  expect((await unlinkPayment(tracker.id, "dec"))?.error).toBeUndefined();
  expect(await linkPayments(tracker.id)).toBe(0);
  expect(await linkedTo("dec")).toBeNull();
  expect((await setPaymentMatching(tracker.id, seat.id, true))?.error).toBeUndefined();
  expect(await linkedTo("dec")).toBe(seat.id);

  // Turning it into a one-off drops the links.
  const form = new FormData();
  for (const [key, value] of Object.entries({ trackerId: tracker.id, id: seat.id, title: seat.title, quantity: "1", unitCost: "125", repeats: "" }))
    form.set(key, value);
  expect((await saveCommitment(null, form))?.error).toBeUndefined();
  expect(await linkedTo("nov")).toBeNull();
  expect((await db.select().from(commitments).where(eq(commitments.id, seat.id)))[0].matchMemo).toBeNull();
});
