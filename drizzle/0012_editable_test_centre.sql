-- 7 Dec 2026: candidates may change their test centre after submission, so test_centre
-- is no longer part of the submitted-application lock. Everything else stays locked.
CREATE OR REPLACE FUNCTION "prevent_locked_application_update"() RETURNS trigger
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
