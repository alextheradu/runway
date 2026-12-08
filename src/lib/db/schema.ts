import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  date,
  index,
  uniqueIndex,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";


export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  hcaId: text("hca_id").notNull().unique(),
  email: text("email").notNull(),
  name: text("name"),
  slackId: text("slack_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  lastLoginAt: timestamp("last_login_at", { withTimezone: true }).notNull().defaultNow(),
});

export const sessions = pgTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("sessions_user_idx").on(table.userId)],
);

export const trackers = pgTable("trackers", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),

  hcbSlug: text("hcb_slug").notNull(),
  hcbOrgId: text("hcb_org_id"),
  hcbName: text("hcb_name"),
  hcbLogo: text("hcb_logo"),
  balanceCents: bigint("balance_cents", { mode: "number" }).notNull().default(0),
  incomingCents: bigint("incoming_cents", { mode: "number" }).notNull().default(0),
  lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
  syncError: text("sync_error"),
  syncTruncated: boolean("sync_truncated").notNull().default(false),

  currencyName: text("currency_name"),
  unitValueMicros: bigint("unit_value_micros", { mode: "number" }).notNull().default(0),
  outstandingUnits: bigint("outstanding_units", { mode: "number" }).notNull().default(0),
  outstandingUpdatedAt: timestamp("outstanding_updated_at", { withTimezone: true }),

  reserveCents: bigint("reserve_cents", { mode: "number" }).notNull().default(0),
  countPlanned: boolean("count_planned").notNull().default(true),

  wpsRateCents: integer("wps_rate_cents").notNull().default(8500),
  incomeMemo: text("income_memo").notNull().default("payouts clearinghouse"),
  fineMemo: text("fine_memo").notNull().default("to fines"),
  /** Ships (Unified YSWS DB) program name to import approved projects from, for YSWSes without their own backend. */
  shipsYsws: text("ships_ysws"),
  shipsSyncedAt: timestamp("ships_synced_at", { withTimezone: true }),
  startsOn: date("starts_on"),
  endsOn: date("ends_on"),

  createdById: uuid("created_by_id").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const memberRole = pgEnum("member_role", ["owner", "editor"]);

export const trackerMembers = pgTable(
  "tracker_members",
  {
    trackerId: uuid("tracker_id")
      .notNull()
      .references(() => trackers.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    role: memberRole("role").notNull().default("editor"),
    addedAt: timestamp("added_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.trackerId, table.email] }), index("members_email_idx").on(table.email)],
);

export const categories = pgTable(
  "categories",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    trackerId: uuid("tracker_id")
      .notNull()
      .references(() => trackers.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    color: text("color").notNull().default("slate"),
    allocatedCents: bigint("allocated_cents", { mode: "number" }).notNull().default(0),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (table) => [index("categories_tracker_idx").on(table.trackerId)],
);

export const ruleField = pgEnum("rule_field", ["memo", "type"]);

export const rules = pgTable(
  "rules",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    trackerId: uuid("tracker_id")
      .notNull()
      .references(() => trackers.id, { onDelete: "cascade" }),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
    field: ruleField("field").notNull().default("memo"),
    pattern: text("pattern").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("rules_tracker_idx").on(table.trackerId)],
);

export const commitmentKind = pgEnum("commitment_kind", ["shop", "external", "grant", "shipping", "other"]);
export const commitmentStatus = pgEnum("commitment_status", ["planned", "committed", "paid", "cancelled"]);
export const commitmentRepeat = pgEnum("commitment_repeat", ["daily", "weekly", "monthly", "yearly"]);

export const commitments = pgTable(
  "commitments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    trackerId: uuid("tracker_id")
      .notNull()
      .references(() => trackers.id, { onDelete: "cascade" }),
    categoryId: uuid("category_id").references(() => categories.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    kind: commitmentKind("kind").notNull().default("other"),
    status: commitmentStatus("status").notNull().default("committed"),
    quantity: integer("quantity").notNull().default(1),
    unitCents: bigint("unit_cents", { mode: "number" }).notNull(),
    dueOn: date("due_on"),
    repeats: commitmentRepeat("repeats"),
    endsOn: date("ends_on"),
    notes: text("notes"),
    hcbTransactionId: text("hcb_transaction_id"),
    /** Repeating only: memo of the HCB payment last linked by hand. Sync links later payments that look the same. */
    matchMemo: text("match_memo"),
    refundCents: bigint("refund_cents", { mode: "number" }),
    refundedAt: timestamp("refunded_at", { withTimezone: true }),
    refundTransactionId: text("refund_transaction_id"),
    externalId: text("external_id"),
    createdByEmail: text("created_by_email"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    closedAt: timestamp("closed_at", { withTimezone: true }),
  },
  (table) => [
    index("commitments_tracker_idx").on(table.trackerId, table.status),
    uniqueIndex("commitments_external_idx").on(table.trackerId, table.externalId),
  ],
);

export const transactions = pgTable(
  "transactions",
  {
    trackerId: uuid("tracker_id")
      .notNull()
      .references(() => trackers.id, { onDelete: "cascade" }),
    id: text("id").notNull(),
    amountCents: bigint("amount_cents", { mode: "number" }).notNull(),
    memo: text("memo").notNull().default(""),
    date: date("date").notNull(),
    type: text("type"),
    pending: boolean("pending").notNull().default(false),
    userName: text("user_name"),
    tags: jsonb("tags").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    categoryId: uuid("category_id").references(() => categories.id, { onDelete: "set null" }),
    /** Outgoing only: money we expect back. Counted as not spent until it lands or is cleared. */
    refundCents: bigint("refund_cents", { mode: "number" }),
    /** Outgoing only: the incoming transaction that refunded it. The pair nets out and shows as one row. */
    refundTransactionId: text("refund_transaction_id"),
    /** Outgoing only: the repeating commitment this paid one charge of. */
    commitmentId: uuid("commitment_id").references(() => commitments.id, { onDelete: "set null" }),
    syncedAt: timestamp("synced_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.trackerId, table.id] }),
    index("transactions_date_idx").on(table.trackerId, table.date),
  ],
);

export const syncLocks = pgTable("sync_locks", {
  trackerId: uuid("tracker_id")
    .primaryKey()
    .references(() => trackers.id, { onDelete: "cascade" }),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
});

export const projectStatus = pgEnum("project_status", ["pending", "approved", "paid_out", "recalled"]);

export const projects = pgTable(
  "projects",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    trackerId: uuid("tracker_id")
      .notNull()
      .references(() => trackers.id, { onDelete: "cascade" }),
    externalId: text("external_id").notNull(),
    title: text("title"),
    url: text("url"),
    author: text("author"),
    /** Author's Slack ID, for their profile picture. */
    authorSlackId: text("author_slack_id"),
    status: projectStatus("status").notNull().default("pending"),
    approvedSeconds: integer("approved_seconds").notNull().default(0),
    coins: bigint("coins", { mode: "number" }).notNull().default(0),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    paidOutAt: timestamp("paid_out_at", { withTimezone: true }),
    recalledAt: timestamp("recalled_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("projects_external_idx").on(table.trackerId, table.externalId)],
);

export const eventType = pgEnum("event_type", ["approved", "paid_out", "recalled", "fined"]);

export const projectEvents = pgTable(
  "project_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    trackerId: uuid("tracker_id")
      .notNull()
      .references(() => trackers.id, { onDelete: "cascade" }),
    projectId: uuid("project_id").references(() => projects.id, { onDelete: "cascade" }),
    type: eventType("type").notNull(),
    approvedSeconds: integer("approved_seconds"),
    coins: bigint("coins", { mode: "number" }),
    amountCents: bigint("amount_cents", { mode: "number" }),
    reason: text("reason"),
    key: text("key"),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("events_tracker_idx").on(table.trackerId, table.at),
    uniqueIndex("events_key_idx").on(table.trackerId, table.key),
  ],
);

export const apiKeys = pgTable(
  "api_keys",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    trackerId: uuid("tracker_id")
      .notNull()
      .references(() => trackers.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    prefix: text("prefix").notNull(),
    hash: text("hash").notNull().unique(),
    createdByEmail: text("created_by_email"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  },
  (table) => [index("api_keys_tracker_idx").on(table.trackerId)],
);

export type User = typeof users.$inferSelect;
export type Tracker = typeof trackers.$inferSelect;
export type Category = typeof categories.$inferSelect;
export type Rule = typeof rules.$inferSelect;
export type Commitment = typeof commitments.$inferSelect;
export type Transaction = typeof transactions.$inferSelect;
export type MemberRole = (typeof memberRole.enumValues)[number];
export type CommitmentKind = (typeof commitmentKind.enumValues)[number];
export type CommitmentStatus = (typeof commitmentStatus.enumValues)[number];
export type CommitmentRepeat = (typeof commitmentRepeat.enumValues)[number];
export type Project = typeof projects.$inferSelect;
export type ProjectEvent = typeof projectEvents.$inferSelect;
export type ProjectStatus = (typeof projectStatus.enumValues)[number];
export type EventType = (typeof eventType.enumValues)[number];
