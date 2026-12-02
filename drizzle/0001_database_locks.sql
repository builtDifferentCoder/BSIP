CREATE FUNCTION "prevent_locked_application_update"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status = 'submitted' AND
    ROW(NEW.id, NEW.user_id, NEW.status, NEW.full_name, NEW.father_name,
        NEW.date_of_birth, NEW.cnic, NEW.gender, NEW.domicile, NEW.posts,
        NEW.fee_per_post, NEW.fee_total, NEW.submitted_at, NEW.declaration_accepted_at)
    IS DISTINCT FROM
    ROW(OLD.id, OLD.user_id, OLD.status, OLD.full_name, OLD.father_name,
        OLD.date_of_birth, OLD.cnic, OLD.gender, OLD.domicile, OLD.posts,
        OLD.fee_per_post, OLD.fee_total, OLD.submitted_at, OLD.declaration_accepted_at)
  THEN
    RAISE EXCEPTION 'Submitted application fields cannot be changed' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "applications_lock_submitted" BEFORE UPDATE ON "applications"
FOR EACH ROW EXECUTE FUNCTION "prevent_locked_application_update"();
--> statement-breakpoint
-- Keep these document path prefixes in sync with src/features/application/locked-fields.ts.
CREATE FUNCTION "is_locked_application_document_path"(field_path text) RETURNS boolean
LANGUAGE sql IMMUTABLE STRICT AS $$
  SELECT EXISTS (
    SELECT 1
    FROM unnest(ARRAY[
      'personal.photo', 'personal.cnicFront', 'personal.cnicBack', 'personal.domicileScan',
      'academics.0', 'technical.certificate', 'technical.pcaa', 'driving.front', 'driving.back'
    ]) AS locked(prefix)
    CROSS JOIN (SELECT regexp_replace(field_path, '\[([0-9]+)\]', '.\1', 'g') AS path) AS normalized
    WHERE path = prefix OR starts_with(path, prefix || '.')
  );
$$;
--> statement-breakpoint
CREATE FUNCTION "prevent_locked_document_change"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE parent_status application_status;
BEGIN
  -- Share-lock each parent before inspecting its status. Submission takes an exclusive row lock.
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
CREATE TRIGGER "application_documents_lock_submitted"
BEFORE INSERT OR UPDATE OR DELETE ON "application_documents"
FOR EACH ROW EXECUTE FUNCTION "prevent_locked_document_change"();
--> statement-breakpoint
CREATE FUNCTION "enforce_voucher_lifecycle"() RETURNS trigger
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
      SELECT 1 FROM users WHERE id = NEW.verified_by AND role = 'admin'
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
CREATE TRIGGER "vouchers_enforce_lifecycle" BEFORE INSERT OR UPDATE ON "vouchers"
FOR EACH ROW EXECUTE FUNCTION "enforce_voucher_lifecycle"();
--> statement-breakpoint
CREATE FUNCTION "set_updated_at"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := statement_timestamp();
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "users_set_updated_at" BEFORE UPDATE ON "users"
FOR EACH ROW EXECUTE FUNCTION "set_updated_at"();
--> statement-breakpoint
CREATE TRIGGER "applications_set_updated_at" BEFORE UPDATE ON "applications"
FOR EACH ROW EXECUTE FUNCTION "set_updated_at"();
--> statement-breakpoint
CREATE TRIGGER "application_documents_set_updated_at" BEFORE UPDATE ON "application_documents"
FOR EACH ROW EXECUTE FUNCTION "set_updated_at"();
--> statement-breakpoint
CREATE TRIGGER "vouchers_set_updated_at" BEFORE UPDATE ON "vouchers"
FOR EACH ROW EXECUTE FUNCTION "set_updated_at"();
--> statement-breakpoint
CREATE TRIGGER "application_edits_set_updated_at" BEFORE UPDATE ON "application_edits"
FOR EACH ROW EXECUTE FUNCTION "set_updated_at"();
--> statement-breakpoint
CREATE TRIGGER "login_attempts_set_updated_at" BEFORE UPDATE ON "login_attempts"
FOR EACH ROW EXECUTE FUNCTION "set_updated_at"();
