CREATE TABLE "site_counters" (
	"key" text PRIMARY KEY NOT NULL,
	"count" bigint DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
INSERT INTO "site_counters" ("key", "count") VALUES ('home_visits', 0) ON CONFLICT DO NOTHING;
