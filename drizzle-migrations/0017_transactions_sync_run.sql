ALTER TABLE "transactions" ADD COLUMN "syncRunId" uuid;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_syncRunId_bankSyncRuns_id_fk" FOREIGN KEY ("syncRunId") REFERENCES "public"."bankSyncRuns"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "transactions_user_sync_run_idx" ON "transactions" USING btree ("userId","syncRunId");