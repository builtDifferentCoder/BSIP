ALTER TABLE "users" ADD COLUMN "mobile" char(11);
--> statement-breakpoint
UPDATE users AS account
SET mobile = btrim(application.data #>> '{personal,mobile}')
FROM applications AS application
WHERE account.id = application.user_id
  AND btrim(application.data #>> '{personal,mobile}') ~ '^03[0-9]{9}$';
