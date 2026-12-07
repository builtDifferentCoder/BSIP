CREATE OR REPLACE FUNCTION "is_locked_application_document_path"(field_path text) RETURNS boolean
LANGUAGE sql IMMUTABLE STRICT AS $$
  SELECT field_path = 'personal.photo' OR starts_with(field_path, 'personal.photo.');
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION "prevent_locked_application_update"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status = 'submitted' AND
    ROW(NEW.id, NEW.user_id, NEW.status, NEW.full_name, NEW.father_name,
        NEW.date_of_birth, NEW.cnic, NEW.gender, NEW.domicile, NEW.posts,
        NEW.data#>'{personal,religion}', NEW.data#>'{personal,disability}', NEW.data#>'{personal,quota}',
        NEW.data#>'{technical,qualifications}', NEW.data->'postLicenceStreams',
        NEW.fee_per_post, NEW.fee_total, NEW.submitted_at, NEW.declaration_accepted_at)
    IS DISTINCT FROM
    ROW(OLD.id, OLD.user_id, OLD.status, OLD.full_name, OLD.father_name,
        OLD.date_of_birth, OLD.cnic, OLD.gender, OLD.domicile, OLD.posts,
        OLD.data#>'{personal,religion}', OLD.data#>'{personal,disability}', OLD.data#>'{personal,quota}',
        OLD.data#>'{technical,qualifications}', OLD.data->'postLicenceStreams',
        OLD.fee_per_post, OLD.fee_total, OLD.submitted_at, OLD.declaration_accepted_at)
  THEN
    RAISE EXCEPTION 'Submitted application fields cannot be changed' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
