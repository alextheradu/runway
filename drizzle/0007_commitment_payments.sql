ALTER TABLE "commitments" ADD COLUMN "match_memo" text;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "commitment_id" uuid;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_commitment_id_commitments_id_fk" FOREIGN KEY ("commitment_id") REFERENCES "public"."commitments"("id") ON DELETE set null ON UPDATE no action;