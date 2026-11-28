CREATE TYPE "public"."commitment_repeat" AS ENUM('daily', 'weekly', 'monthly', 'yearly');--> statement-breakpoint
ALTER TABLE "commitments" ADD COLUMN "repeats" "commitment_repeat";--> statement-breakpoint
ALTER TABLE "commitments" ADD COLUMN "ends_on" date;--> statement-breakpoint
ALTER TABLE "commitments" ADD COLUMN "refund_cents" bigint;--> statement-breakpoint
ALTER TABLE "commitments" ADD COLUMN "refunded_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "commitments" ADD COLUMN "refund_transaction_id" text;