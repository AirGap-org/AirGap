CREATE TYPE "public"."transferDirectionEnum" AS ENUM('out', 'in');--> statement-breakpoint
ALTER TYPE "public"."typeTransactionEnum" ADD VALUE 'transfert';--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "transferId" uuid;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "transferDirection" "transferDirectionEnum";--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "transferAccountId" uuid;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_transferAccountId_accounts_id_fk" FOREIGN KEY ("transferAccountId") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "transactions_transfer_idx" ON "transactions" USING btree ("transferId");