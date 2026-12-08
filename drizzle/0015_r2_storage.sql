ALTER TABLE application_documents DISABLE TRIGGER application_documents_lock_submitted;
--> statement-breakpoint
ALTER TABLE application_documents RENAME COLUMN cloudinary_public_id TO storage_key;
--> statement-breakpoint
ALTER TABLE application_documents RENAME COLUMN format TO content_type;
--> statement-breakpoint
ALTER TABLE application_documents ADD COLUMN storage_legacy boolean NOT NULL DEFAULT true;
--> statement-breakpoint
UPDATE application_documents SET content_type = CASE lower(content_type)
  WHEN 'pdf' THEN 'application/pdf' WHEN 'png' THEN 'image/png' ELSE 'image/jpeg' END;
--> statement-breakpoint
ALTER TABLE application_documents ALTER COLUMN storage_legacy SET DEFAULT false,
  DROP COLUMN resource_type, DROP COLUMN delivery_type, DROP COLUMN secure_url;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION prevent_locked_document_change() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE parent_status application_status;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF current_setting('basip.legacy_storage_migration', true) = 'on'
      AND OLD.storage_legacy AND NOT NEW.storage_legacy
      AND NEW.storage_key IS DISTINCT FROM OLD.storage_key
      AND (to_jsonb(NEW) - ARRAY['storage_key','content_type','bytes','storage_legacy','updated_at'])
          = (to_jsonb(OLD) - ARRAY['storage_key','content_type','bytes','storage_legacy','updated_at'])
    THEN RETURN NEW;
    END IF;
  END IF;
  IF TG_OP <> 'INSERT' AND is_locked_application_document_path(OLD.field_path) THEN
    SELECT status INTO parent_status FROM applications WHERE id = OLD.application_id FOR SHARE;
    IF parent_status = 'submitted' THEN
      RAISE EXCEPTION 'Submitted application documents cannot be changed' USING ERRCODE = '23514';
    END IF;
  END IF;
  IF TG_OP <> 'DELETE' AND is_locked_application_document_path(NEW.field_path) THEN
    SELECT status INTO parent_status FROM applications WHERE id = NEW.application_id FOR SHARE;
    IF parent_status = 'submitted' THEN
      RAISE EXCEPTION 'Cannot add or move documents into a locked field' USING ERRCODE = '23514';
    END IF;
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
ALTER TABLE application_documents ENABLE TRIGGER application_documents_lock_submitted;
--> statement-breakpoint
ALTER TABLE pending_asset_deletions DROP CONSTRAINT pending_asset_deletions_asset_unique;
--> statement-breakpoint
ALTER TABLE pending_asset_deletions RENAME COLUMN public_id TO storage_key;
--> statement-breakpoint
ALTER TABLE pending_asset_deletions ADD COLUMN storage_legacy boolean NOT NULL DEFAULT true,
  DROP COLUMN resource_type, DROP COLUMN delivery_type;
--> statement-breakpoint
ALTER TABLE pending_asset_deletions ALTER COLUMN storage_legacy SET DEFAULT false;
--> statement-breakpoint
CREATE UNIQUE INDEX pending_asset_deletions_asset_unique ON pending_asset_deletions (user_id, storage_key)
  WHERE NOT storage_legacy;
--> statement-breakpoint
ALTER TABLE vouchers DISABLE TRIGGER vouchers_enforce_lifecycle;
--> statement-breakpoint
ALTER TABLE vouchers RENAME COLUMN receipt_public_id TO receipt_key;
--> statement-breakpoint
ALTER TABLE vouchers RENAME COLUMN receipt_format TO receipt_content_type;
--> statement-breakpoint
ALTER TABLE vouchers DROP COLUMN receipt_url, ADD COLUMN receipt_filename text,
  ADD COLUMN receipt_bytes integer, ADD COLUMN storage_legacy boolean NOT NULL DEFAULT false;
--> statement-breakpoint
UPDATE vouchers SET storage_legacy = true,
  receipt_content_type = CASE lower(receipt_content_type)
    WHEN 'pdf' THEN 'application/pdf' WHEN 'png' THEN 'image/png' ELSE 'image/jpeg' END
  WHERE receipt_key IS NOT NULL;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION enforce_voucher_lifecycle() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'pending' OR NEW.storage_legacy OR num_nonnulls(
      NEW.receipt_key, NEW.receipt_content_type, NEW.receipt_filename, NEW.receipt_bytes, NEW.transaction_ref,
      NEW.paid_amount, NEW.paid_on, NEW.payment_channel, NEW.receipt_submitted_at, NEW.verified_at, NEW.verified_by
    ) <> 0 THEN
      RAISE EXCEPTION 'A new voucher must be pending without receipt or verification details' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  END IF;

  IF current_setting('basip.legacy_storage_migration', true) = 'on'
    AND OLD.storage_legacy AND NOT NEW.storage_legacy AND NEW.receipt_key IS DISTINCT FROM OLD.receipt_key
    AND (to_jsonb(NEW) - ARRAY['receipt_key','receipt_content_type','receipt_filename','receipt_bytes','storage_legacy','updated_at'])
        = (to_jsonb(OLD) - ARRAY['receipt_key','receipt_content_type','receipt_filename','receipt_bytes','storage_legacy','updated_at'])
  THEN RETURN NEW;
  END IF;

  IF ROW(NEW.id, NEW.voucher_no, NEW.amount, NEW.fee_per_post, NEW.posts, NEW.bank_snapshot,
         NEW.application_id, NEW.user_id, NEW.issued_at, NEW.due_date, NEW.created_at)
    IS DISTINCT FROM ROW(OLD.id, OLD.voucher_no, OLD.amount, OLD.fee_per_post, OLD.posts, OLD.bank_snapshot,
         OLD.application_id, OLD.user_id, OLD.issued_at, OLD.due_date, OLD.created_at)
  THEN
    RAISE EXCEPTION 'Issued voucher fields cannot be changed' USING ERRCODE = '23514';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status
    AND NOT ((OLD.status = 'pending' AND NEW.status = 'unverified')
         OR (OLD.status = 'unverified' AND NEW.status::text IN ('verified', 'rejected')))
  THEN
    RAISE EXCEPTION 'Invalid voucher status transition' USING ERRCODE = '23514';
  END IF;

  IF OLD.status = 'pending' AND NEW.status = 'unverified' THEN
    IF num_nonnulls(NEW.receipt_key, NEW.receipt_content_type, NEW.receipt_filename, NEW.receipt_bytes, NEW.transaction_ref,
                    NEW.paid_amount, NEW.paid_on, NEW.payment_channel, NEW.receipt_submitted_at) <> 9
      OR NEW.receipt_bytes <= 0 OR NEW.storage_legacy
    THEN
      RAISE EXCEPTION 'Provide all receipt fields when submitting a receipt' USING ERRCODE = '23514';
    END IF;
  ELSIF ROW(NEW.receipt_key, NEW.receipt_content_type, NEW.receipt_filename, NEW.receipt_bytes, NEW.storage_legacy,
            NEW.transaction_ref, NEW.paid_amount, NEW.paid_on, NEW.payment_channel, NEW.receipt_submitted_at)
      IS DISTINCT FROM ROW(OLD.receipt_key, OLD.receipt_content_type, OLD.receipt_filename, OLD.receipt_bytes, OLD.storage_legacy,
            OLD.transaction_ref, OLD.paid_amount, OLD.paid_on, OLD.payment_channel, OLD.receipt_submitted_at)
  THEN
    RAISE EXCEPTION 'Receipt fields may only be set during receipt submission' USING ERRCODE = '23514';
  END IF;

  IF OLD.status = 'unverified' AND NEW.status = 'verified' THEN
    IF NEW.verified_at IS NULL OR NOT EXISTS (SELECT 1 FROM admins WHERE id = NEW.verified_by) THEN
      RAISE EXCEPTION 'Voucher verification requires an admin and verification time' USING ERRCODE = '23514';
    END IF;
  ELSIF ROW(NEW.verified_at, NEW.verified_by) IS DISTINCT FROM ROW(OLD.verified_at, OLD.verified_by) THEN
    RAISE EXCEPTION 'Verification fields may only be set during verification' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
ALTER TABLE vouchers ENABLE TRIGGER vouchers_enforce_lifecycle;
