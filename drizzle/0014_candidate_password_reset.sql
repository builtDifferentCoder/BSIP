-- Development databases may have run the earlier recovery prototype.
-- Preserve its attempt history separately and retire outstanding prototype tokens.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'password_reset_attempts'
      AND column_name = 'email_normalized'
  ) THEN
    ALTER TABLE "password_reset_attempts" RENAME TO "legacy_password_reset_attempts";
    ALTER TABLE "legacy_password_reset_attempts" RENAME CONSTRAINT "password_reset_attempts_pkey" TO "legacy_password_reset_attempts_pkey";
    ALTER INDEX "password_reset_attempts_ip_created_idx" RENAME TO "legacy_password_reset_attempts_ip_created_idx";
    IF to_regclass('public.password_reset_tokens') IS NOT NULL THEN
      UPDATE "password_reset_tokens" SET "used_at" = now() WHERE "used_at" IS NULL;
    END IF;
  END IF;
END;
$$;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "password_reset_attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"cnic" char(13) NOT NULL,
	"ip" text NOT NULL,
	"succeeded" boolean NOT NULL,
	"throttled" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "password_reset_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"token_hash" char(64) NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"request_ip" text NOT NULL,
	CONSTRAINT "password_reset_tokens_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "password_reset_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "token_version" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "password_changed_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "password_reset_attempts_cnic_created_idx" ON "password_reset_attempts" USING btree ("cnic","created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "password_reset_attempts_ip_created_idx" ON "password_reset_attempts" USING btree ("ip","created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "password_reset_tokens_user_used_idx" ON "password_reset_tokens" USING btree ("user_id","used_at");
