CREATE TYPE "public"."event_type" AS ENUM('approved', 'paid_out', 'recalled', 'fined');--> statement-breakpoint
CREATE TYPE "public"."project_status" AS ENUM('pending', 'approved', 'paid_out', 'recalled');--> statement-breakpoint
CREATE TABLE "api_keys" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tracker_id" uuid NOT NULL,
	"name" text NOT NULL,
	"prefix" text NOT NULL,
	"hash" text NOT NULL,
	"created_by_email" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_used_at" timestamp with time zone,
	CONSTRAINT "api_keys_hash_unique" UNIQUE("hash")
);
--> statement-breakpoint
CREATE TABLE "project_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tracker_id" uuid NOT NULL,
	"project_id" uuid,
	"type" "event_type" NOT NULL,
	"approved_seconds" integer,
	"coins" bigint,
	"amount_cents" bigint,
	"reason" text,
	"key" text,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "projects" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tracker_id" uuid NOT NULL,
	"external_id" text NOT NULL,
	"title" text,
	"url" text,
	"author" text,
	"status" "project_status" DEFAULT 'pending' NOT NULL,
	"approved_seconds" integer DEFAULT 0 NOT NULL,
	"coins" bigint DEFAULT 0 NOT NULL,
	"approved_at" timestamp with time zone,
	"paid_out_at" timestamp with time zone,
	"recalled_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "commitments" ADD COLUMN "external_id" text;--> statement-breakpoint
ALTER TABLE "trackers" ADD COLUMN "wps_rate_cents" integer DEFAULT 8500 NOT NULL;--> statement-breakpoint
ALTER TABLE "trackers" ADD COLUMN "income_memo" text DEFAULT 'payouts clearinghouse' NOT NULL;--> statement-breakpoint
ALTER TABLE "trackers" ADD COLUMN "fine_memo" text DEFAULT 'to fines' NOT NULL;--> statement-breakpoint
ALTER TABLE "api_keys" ADD CONSTRAINT "api_keys_tracker_id_trackers_id_fk" FOREIGN KEY ("tracker_id") REFERENCES "public"."trackers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_events" ADD CONSTRAINT "project_events_tracker_id_trackers_id_fk" FOREIGN KEY ("tracker_id") REFERENCES "public"."trackers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_events" ADD CONSTRAINT "project_events_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_tracker_id_trackers_id_fk" FOREIGN KEY ("tracker_id") REFERENCES "public"."trackers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "api_keys_tracker_idx" ON "api_keys" USING btree ("tracker_id");--> statement-breakpoint
CREATE INDEX "events_tracker_idx" ON "project_events" USING btree ("tracker_id","at");--> statement-breakpoint
CREATE UNIQUE INDEX "events_key_idx" ON "project_events" USING btree ("tracker_id","key");--> statement-breakpoint
CREATE UNIQUE INDEX "projects_external_idx" ON "projects" USING btree ("tracker_id","external_id");--> statement-breakpoint
CREATE UNIQUE INDEX "commitments_external_idx" ON "commitments" USING btree ("tracker_id","external_id");