ALTER TABLE vouchers ADD COLUMN rejection_reason text;
--> statement-breakpoint
UPDATE vouchers SET rejection_reason = 'Your application is rejected'
  WHERE status = 'rejected' AND rejection_reason IS NULL;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION enforce_voucher_lifecycle() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'pending' OR NEW.storage_legacy OR num_nonnulls(
      NEW.receipt_key, NEW.receipt_content_type, NEW.receipt_filename, NEW.receipt_bytes, NEW.transaction_ref,
      NEW.paid_amount, NEW.paid_on, NEW.payment_channel, NEW.receipt_submitted_at, NEW.verified_at, NEW.verified_by, NEW.rejection_reason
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
         OR (OLD.status = 'unverified' AND NEW.status::text IN ('verified', 'rejected'))
         OR (OLD.status = 'rejected' AND NEW.status = 'verified'))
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

  IF OLD.status = 'unverified' AND NEW.status = 'rejected' THEN
    IF NEW.rejection_reason IS NULL OR NEW.rejection_reason !~ '[^[:space:]]' THEN
      RAISE EXCEPTION 'Voucher rejection requires a reason' USING ERRCODE = '23514';
    END IF;
  ELSIF NEW.rejection_reason IS DISTINCT FROM OLD.rejection_reason THEN
    RAISE EXCEPTION 'The reason may only be set during rejection' USING ERRCODE = '23514';
  END IF;

  IF OLD.status IN ('unverified', 'rejected') AND NEW.status = 'verified' THEN
    IF NEW.verified_at IS NULL OR NOT EXISTS (SELECT 1 FROM admins WHERE id = NEW.verified_by) THEN
      RAISE EXCEPTION 'Voucher verification requires an admin and verification time' USING ERRCODE = '23514';
    END IF;
  ELSIF ROW(NEW.verified_at, NEW.verified_by) IS DISTINCT FROM ROW(OLD.verified_at, OLD.verified_by) THEN
    RAISE EXCEPTION 'Verification fields may only be set during verification' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
