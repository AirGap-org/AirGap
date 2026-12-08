ALTER TABLE "bankConnections" ADD COLUMN "appName" varchar(255);--> statement-breakpoint
ALTER TABLE "bankConnections" ADD COLUMN "verifiedAt" timestamp with time zone;