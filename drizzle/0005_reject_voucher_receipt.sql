ALTER TYPE "public"."voucher_status" ADD VALUE 'rejected';
--> statement-breakpoint
-- Compare the new label as text while the enum addition is in the migration transaction.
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
         OR (OLD.status = 'unverified' AND NEW.status::text IN ('verified', 'rejected')))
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
