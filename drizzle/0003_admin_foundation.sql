CREATE TABLE "admin_audit_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"admin_id" uuid NOT NULL,
	"action" text NOT NULL,
	"target_type" text,
	"target_id" uuid,
	"meta" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"ip" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "admin_login_attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"ip" text NOT NULL,
	"succeeded" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "admins" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"full_name" text NOT NULL,
	"password_hash" text NOT NULL,
	"is_super" boolean DEFAULT false NOT NULL,
	"created_by" uuid,
	"last_login_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admins_email_unique" UNIQUE("email"),
	CONSTRAINT "admins_email_normalized" CHECK ("admins"."email" = lower(btrim("admins"."email")) AND "admins"."email" <> '')
);
--> statement-breakpoint
ALTER TABLE "vouchers" DROP CONSTRAINT "vouchers_verified_by_users_id_fk";
--> statement-breakpoint
ALTER TABLE "applications" ADD COLUMN "test_centre" text;--> statement-breakpoint
ALTER TABLE "applications" ADD COLUMN "province" text;--> statement-breakpoint
ALTER TABLE "applications" ADD COLUMN "district" text;--> statement-breakpoint
ALTER TABLE "admin_audit_log" ADD CONSTRAINT "admin_audit_log_admin_id_admins_id_fk" FOREIGN KEY ("admin_id") REFERENCES "public"."admins"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admins" ADD CONSTRAINT "admins_created_by_admins_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."admins"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "admin_login_attempts_throttle_idx" ON "admin_login_attempts" USING btree ("email","ip","created_at") WHERE NOT "admin_login_attempts"."succeeded";--> statement-breakpoint
-- Preserve IDs so existing voucher verification history carries forward.
INSERT INTO admins (id, email, full_name, password_hash, is_super, created_at, updated_at)
SELECT id, email, full_name, password_hash, true, created_at, updated_at
FROM users WHERE role = 'admin';
--> statement-breakpoint
-- Legacy admin accounts could have used the candidate form. Stop atomically if
-- a staff identity owns candidate data that requires an explicit migration.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM users u WHERE u.role = 'admin' AND (
      EXISTS (SELECT 1 FROM applications WHERE user_id = u.id)
      OR EXISTS (SELECT 1 FROM vouchers WHERE user_id = u.id)
      OR EXISTS (SELECT 1 FROM application_edits WHERE user_id = u.id)
    )
  ) THEN
    RAISE EXCEPTION 'A legacy admin owns candidate records. Reassign those records before migrating staff.';
  END IF;
END;
$$;
--> statement-breakpoint
DELETE FROM users WHERE role = 'admin';
--> statement-breakpoint
UPDATE applications
SET test_centre = data->>'testCenter',
    province = data#>>'{personal,address,province}',
    district = CASE WHEN data#>>'{personal,address,district}' = 'Other'
                   THEN data#>>'{personal,address,districtOther}'
                   ELSE data#>>'{personal,address,district}' END
WHERE status = 'submitted';
--> statement-breakpoint
CREATE OR REPLACE FUNCTION "prevent_locked_application_update"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status = 'submitted' AND
    ROW(NEW.id, NEW.user_id, NEW.status, NEW.full_name, NEW.father_name,
        NEW.date_of_birth, NEW.cnic, NEW.gender, NEW.domicile, NEW.test_centre, NEW.posts,
        NEW.fee_per_post, NEW.fee_total, NEW.submitted_at, NEW.declaration_accepted_at)
    IS DISTINCT FROM
    ROW(OLD.id, OLD.user_id, OLD.status, OLD.full_name, OLD.father_name,
        OLD.date_of_birth, OLD.cnic, OLD.gender, OLD.domicile, OLD.test_centre, OLD.posts,
        OLD.fee_per_post, OLD.fee_total, OLD.submitted_at, OLD.declaration_accepted_at)
  THEN
    RAISE EXCEPTION 'Submitted application fields cannot be changed' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

--> statement-breakpoint
CREATE OR REPLACE FUNCTION "enforce_voucher_lifecycle"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'pending' OR num_nonnulls(
      NEW.receipt_public_id, NEW.receipt_url, NEW.receipt_format, NEW.transaction_ref,
      NEW.paid_amount, NEW.paid_on, NEW.payment_channel, NEW.receipt_submitted_at, NEW.verified_at, NEW.verified_by
    ) <> 0 THEN
      RAISE EXCEPTION 'A new voucher must be pending without receipt or verification details' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  END IF;

  IF ROW(NEW.id, NEW.voucher_no, NEW.amount, NEW.fee_per_post, NEW.posts, NEW.bank_snapshot,
         NEW.application_id, NEW.user_id, NEW.issued_at, NEW.due_date, NEW.created_at)
    IS DISTINCT FROM
     ROW(OLD.id, OLD.voucher_no, OLD.amount, OLD.fee_per_post, OLD.posts, OLD.bank_snapshot,
         OLD.application_id, OLD.user_id, OLD.issued_at, OLD.due_date, OLD.created_at)
  THEN
    RAISE EXCEPTION 'Issued voucher fields cannot be changed' USING ERRCODE = '23514';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status
    AND NOT ((OLD.status = 'pending' AND NEW.status = 'unverified')
         OR (OLD.status = 'unverified' AND NEW.status = 'verified'))
  THEN
    RAISE EXCEPTION 'Invalid voucher status transition' USING ERRCODE = '23514';
  END IF;

  IF OLD.status = 'pending' AND NEW.status = 'unverified' THEN
    IF num_nonnulls(NEW.receipt_public_id, NEW.receipt_url, NEW.receipt_format, NEW.transaction_ref,
                    NEW.paid_amount, NEW.paid_on, NEW.payment_channel, NEW.receipt_submitted_at) <> 8
    THEN
      RAISE EXCEPTION 'Provide all receipt fields when submitting a receipt' USING ERRCODE = '23514';
    END IF;
  ELSIF ROW(NEW.receipt_public_id, NEW.receipt_url, NEW.receipt_format, NEW.transaction_ref,
            NEW.paid_amount, NEW.paid_on, NEW.payment_channel, NEW.receipt_submitted_at)
      IS DISTINCT FROM
        ROW(OLD.receipt_public_id, OLD.receipt_url, OLD.receipt_format, OLD.transaction_ref,
            OLD.paid_amount, OLD.paid_on, OLD.payment_channel, OLD.receipt_submitted_at)
  THEN
    RAISE EXCEPTION 'Receipt fields may only be set during receipt submission' USING ERRCODE = '23514';
  END IF;

  IF OLD.status = 'unverified' AND NEW.status = 'verified' THEN
    IF NEW.verified_at IS NULL OR NOT EXISTS (
      SELECT 1 FROM admins WHERE id = NEW.verified_by
    ) THEN
      RAISE EXCEPTION 'Voucher verification requires an admin and verification time' USING ERRCODE = '23514';
    END IF;
  ELSIF ROW(NEW.verified_at, NEW.verified_by) IS DISTINCT FROM ROW(OLD.verified_at, OLD.verified_by) THEN
    RAISE EXCEPTION 'Verification fields may only be set during verification' USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER admins_set_updated_at BEFORE UPDATE ON admins
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
ALTER TABLE "vouchers" ADD CONSTRAINT "vouchers_verified_by_admins_id_fk" FOREIGN KEY ("verified_by") REFERENCES "public"."admins"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "applications_status_submitted_idx" ON "applications" USING btree ("status","submitted_at");--> statement-breakpoint
CREATE INDEX "applications_province_idx" ON "applications" USING btree ("province");--> statement-breakpoint
CREATE INDEX "applications_test_centre_idx" ON "applications" USING btree ("test_centre");--> statement-breakpoint
CREATE INDEX "applications_posts_idx" ON "applications" USING gin ("posts");--> statement-breakpoint
CREATE INDEX "users_created_at_idx" ON "users" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "vouchers_status_idx" ON "vouchers" USING btree ("status");--> statement-breakpoint
ALTER TABLE "users" DROP COLUMN "role";--> statement-breakpoint
DROP TYPE "public"."user_role";