ALTER TABLE "transactions" ADD COLUMN "refund_cents" bigint;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "refund_transaction_id" text;