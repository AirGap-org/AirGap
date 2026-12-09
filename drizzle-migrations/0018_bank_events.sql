CREATE TABLE "bankEvents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"userId" uuid NOT NULL,
	"connectionId" uuid,
	"event" varchar(64) NOT NULL,
	"step" varchar(32),
	"outcome" varchar(16) DEFAULT 'info' NOT NULL,
	"errorCode" varchar(64),
	"durationMs" integer,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "bankEvents" ADD CONSTRAINT "bankEvents_userId_users_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bankEvents" ADD CONSTRAINT "bankEvents_connectionId_bankConnections_id_fk" FOREIGN KEY ("connectionId") REFERENCES "public"."bankConnections"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "bank_events_user_created_idx" ON "bankEvents" USING btree ("userId","createdAt");--> statement-breakpoint
CREATE INDEX "bank_events_event_created_idx" ON "bankEvents" USING btree ("event","createdAt");--> statement-breakpoint
CREATE INDEX "bank_events_connection_idx" ON "bankEvents" USING btree ("connectionId");