CREATE TABLE "pending_storage_deletions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"storage_key" text NOT NULL,
	"provider" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_error" text,
	CONSTRAINT "pending_storage_deletions_provider" CHECK ("pending_storage_deletions"."provider" IN ('r2', 'cloudinary'))
);
--> statement-breakpoint
CREATE INDEX "pending_storage_deletions_retry_idx" ON "pending_storage_deletions" USING btree ("attempts","created_at","id");
--> statement-breakpoint
CREATE OR REPLACE FUNCTION prevent_locked_document_change() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE parent_status application_status;
BEGIN
  IF TG_OP = 'DELETE' AND current_setting('basip.admin_delete', true) = 'on' THEN
    RETURN OLD;
  END IF;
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
