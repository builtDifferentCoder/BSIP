ALTER TABLE "users" ADD COLUMN "cnic" char(13);--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_cnic_unique" UNIQUE("cnic");--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_cnic_format" CHECK ("cnic" ~ '^[1-7][0-9]{12}$');--> statement-breakpoint
WITH candidates AS (
  SELECT user_id, status, regexp_replace(
    coalesce(nullif(btrim(cnic::text), ''), data #>> '{personal,cnic}'), '[[:space:]-]', '', 'g'
  ) AS cnic
  FROM applications
), matches AS (
  SELECT user_id, status, cnic,
    count(*) OVER (PARTITION BY cnic) AS owners,
    count(*) FILTER (WHERE status = 'submitted') OVER (PARTITION BY cnic) AS submitted_owners
  FROM candidates WHERE cnic ~ '^[1-7][0-9]{12}$'
)
UPDATE users AS account SET cnic = matches.cnic
FROM matches WHERE account.id = matches.user_id
  AND (matches.owners = 1 OR (matches.status = 'submitted' AND matches.submitted_owners = 1));
--> statement-breakpoint
-- Backfill the extracted CNIC while this migration holds an exclusive table lock.
ALTER TABLE applications DISABLE TRIGGER applications_lock_submitted;--> statement-breakpoint
UPDATE applications AS application SET cnic = account.cnic
FROM users AS account
WHERE application.user_id = account.id AND account.cnic IS NOT NULL
  AND application.cnic IS DISTINCT FROM account.cnic;
--> statement-breakpoint
ALTER TABLE applications ENABLE TRIGGER applications_lock_submitted;--> statement-breakpoint
ALTER TABLE "login_attempts" RENAME COLUMN "email" TO "cnic";--> statement-breakpoint
UPDATE login_attempts AS attempt SET cnic = account.cnic
FROM users AS account WHERE attempt.cnic = account.email AND account.cnic IS NOT NULL;
--> statement-breakpoint
-- Historical attempts without a matching account cannot be attributed to a CNIC.
DELETE FROM login_attempts WHERE cnic !~ '^[1-7][0-9]{12}$';--> statement-breakpoint
ALTER TABLE "login_attempts" ALTER COLUMN "cnic" SET DATA TYPE char(13);--> statement-breakpoint
DO $$
DECLARE missing_user uuid;
BEGIN
  IF EXISTS (SELECT 1 FROM users WHERE cnic IS NULL) THEN
    FOR missing_user IN SELECT id FROM users WHERE cnic IS NULL ORDER BY id LOOP
      RAISE NOTICE 'Candidate without CNIC: %', missing_user;
    END LOOP;
  ELSE
    ALTER TABLE users ALTER COLUMN cnic SET NOT NULL;
  END IF;
END $$;
