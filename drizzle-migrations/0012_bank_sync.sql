CREATE TABLE "bankAccounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"userId" uuid NOT NULL,
	"connectionId" uuid NOT NULL,
	"bankSessionId" uuid,
	"externalAccountUid" varchar(255) NOT NULL,
	"identificationHash" varchar(255) NOT NULL,
	"iban" text,
	"name" varchar(255),
	"currency" varchar(3),
	"linkedAccountId" uuid,
	"syncFromDate" timestamp with time zone,
	"lastBalance" numeric(15, 3),
	"status" varchar(32) DEFAULT 'pending' NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bankAuthRequests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"userId" uuid NOT NULL,
	"connectionId" uuid NOT NULL,
	"stateHash" varchar(64) NOT NULL,
	"aspspName" varchar(255) NOT NULL,
	"aspspCountry" varchar(2) NOT NULL,
	"expiresAt" timestamp with time zone NOT NULL,
	"consumedAt" timestamp with time zone,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bankConnections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"userId" uuid NOT NULL,
	"provider" varchar(32) DEFAULT 'enablebanking' NOT NULL,
	"environment" varchar(16) DEFAULT 'SANDBOX' NOT NULL,
	"appId" varchar(255) NOT NULL,
	"encryptedPrivateKey" text NOT NULL,
	"keyFingerprint" varchar(64) NOT NULL,
	"redirectUrl" varchar(2048) NOT NULL,
	"status" varchar(32) DEFAULT 'pending' NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bankSessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"userId" uuid NOT NULL,
	"connectionId" uuid NOT NULL,
	"externalSessionId" varchar(255) NOT NULL,
	"aspspName" varchar(255) NOT NULL,
	"aspspCountry" varchar(2) NOT NULL,
	"accessValidUntil" timestamp with time zone NOT NULL,
	"status" varchar(32) DEFAULT 'AUTHORIZED' NOT NULL,
	"lastSyncedAt" timestamp with time zone,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bankSyncRuns" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"userId" uuid NOT NULL,
	"connectionId" uuid NOT NULL,
	"bankSessionId" uuid,
	"startedAt" timestamp with time zone DEFAULT now() NOT NULL,
	"finishedAt" timestamp with time zone,
	"status" varchar(32) DEFAULT 'running' NOT NULL,
	"accountsSynced" integer DEFAULT 0 NOT NULL,
	"transactionsImported" integer DEFAULT 0 NOT NULL,
	"errorCode" varchar(64),
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "source" varchar(16) DEFAULT 'manual' NOT NULL;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "externalId" varchar(128);--> statement-breakpoint
ALTER TABLE "bankAccounts" ADD CONSTRAINT "bankAccounts_userId_users_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bankAccounts" ADD CONSTRAINT "bankAccounts_connectionId_bankConnections_id_fk" FOREIGN KEY ("connectionId") REFERENCES "public"."bankConnections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bankAccounts" ADD CONSTRAINT "bankAccounts_bankSessionId_bankSessions_id_fk" FOREIGN KEY ("bankSessionId") REFERENCES "public"."bankSessions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bankAccounts" ADD CONSTRAINT "bankAccounts_linkedAccountId_accounts_id_fk" FOREIGN KEY ("linkedAccountId") REFERENCES "public"."accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bankAuthRequests" ADD CONSTRAINT "bankAuthRequests_userId_users_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bankAuthRequests" ADD CONSTRAINT "bankAuthRequests_connectionId_bankConnections_id_fk" FOREIGN KEY ("connectionId") REFERENCES "public"."bankConnections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bankConnections" ADD CONSTRAINT "bankConnections_userId_users_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bankSessions" ADD CONSTRAINT "bankSessions_userId_users_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bankSessions" ADD CONSTRAINT "bankSessions_connectionId_bankConnections_id_fk" FOREIGN KEY ("connectionId") REFERENCES "public"."bankConnections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bankSyncRuns" ADD CONSTRAINT "bankSyncRuns_userId_users_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bankSyncRuns" ADD CONSTRAINT "bankSyncRuns_connectionId_bankConnections_id_fk" FOREIGN KEY ("connectionId") REFERENCES "public"."bankConnections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bankSyncRuns" ADD CONSTRAINT "bankSyncRuns_bankSessionId_bankSessions_id_fk" FOREIGN KEY ("bankSessionId") REFERENCES "public"."bankSessions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "bank_accounts_connection_identification_idx" ON "bankAccounts" USING btree ("connectionId","identificationHash");--> statement-breakpoint
CREATE INDEX "bank_accounts_user_idx" ON "bankAccounts" USING btree ("userId");--> statement-breakpoint
CREATE INDEX "bank_accounts_linked_account_idx" ON "bankAccounts" USING btree ("linkedAccountId");--> statement-breakpoint
CREATE INDEX "bank_accounts_session_idx" ON "bankAccounts" USING btree ("bankSessionId");--> statement-breakpoint
CREATE UNIQUE INDEX "bank_auth_requests_state_hash_idx" ON "bankAuthRequests" USING btree ("stateHash");--> statement-breakpoint
CREATE INDEX "bank_auth_requests_user_idx" ON "bankAuthRequests" USING btree ("userId");--> statement-breakpoint
CREATE INDEX "bank_auth_requests_connection_idx" ON "bankAuthRequests" USING btree ("connectionId");--> statement-breakpoint
CREATE INDEX "bank_auth_requests_expires_idx" ON "bankAuthRequests" USING btree ("expiresAt");--> statement-breakpoint
CREATE UNIQUE INDEX "bank_connections_app_id_idx" ON "bankConnections" USING btree ("appId");--> statement-breakpoint
CREATE INDEX "bank_connections_user_idx" ON "bankConnections" USING btree ("userId");--> statement-breakpoint
CREATE INDEX "bank_connections_user_status_idx" ON "bankConnections" USING btree ("userId","status");--> statement-breakpoint
CREATE UNIQUE INDEX "bank_sessions_connection_external_idx" ON "bankSessions" USING btree ("connectionId","externalSessionId");--> statement-breakpoint
CREATE INDEX "bank_sessions_user_idx" ON "bankSessions" USING btree ("userId");--> statement-breakpoint
CREATE INDEX "bank_sessions_connection_idx" ON "bankSessions" USING btree ("connectionId");--> statement-breakpoint
CREATE INDEX "bank_sessions_user_valid_until_idx" ON "bankSessions" USING btree ("userId","accessValidUntil");--> statement-breakpoint
CREATE INDEX "bank_sync_runs_user_idx" ON "bankSyncRuns" USING btree ("userId");--> statement-breakpoint
CREATE INDEX "bank_sync_runs_connection_idx" ON "bankSyncRuns" USING btree ("connectionId");--> statement-breakpoint
CREATE INDEX "bank_sync_runs_user_started_idx" ON "bankSyncRuns" USING btree ("userId","startedAt");--> statement-breakpoint
CREATE INDEX "bank_sync_runs_status_idx" ON "bankSyncRuns" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "transactions_user_source_external_idx" ON "transactions" USING btree ("userId","source","externalId") WHERE "transactions"."externalId" IS NOT NULL;