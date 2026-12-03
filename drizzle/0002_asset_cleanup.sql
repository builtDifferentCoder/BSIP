CREATE TABLE "pending_asset_deletions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"public_id" text NOT NULL,
	"resource_type" text NOT NULL,
	"delivery_type" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pending_asset_deletions_asset_unique" UNIQUE("user_id","public_id","resource_type","delivery_type")
);
--> statement-breakpoint
ALTER TABLE "pending_asset_deletions" ADD CONSTRAINT "pending_asset_deletions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;