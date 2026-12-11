ALTER TABLE "users" DROP CONSTRAINT "users_cnic_format";--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_cnic_format" CHECK ("users"."cnic" ~ '^[1-9][0-9]{12}$');