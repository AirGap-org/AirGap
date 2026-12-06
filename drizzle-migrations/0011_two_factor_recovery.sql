CREATE TABLE "twoFactorRecoveryCodes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"userId" uuid NOT NULL,
	"codeHash" varchar(64) NOT NULL,
	"usedAt" timestamp,
	"createdAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "twoFactorRecoveryCodes" ADD CONSTRAINT "twoFactorRecoveryCodes_userId_users_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "two_factor_recovery_user_hash_idx" ON "twoFactorRecoveryCodes" USING btree ("userId","codeHash");--> statement-breakpoint
CREATE INDEX "two_factor_recovery_user_used_idx" ON "twoFactorRecoveryCodes" USING btree ("userId","usedAt");