-- due_date is a calendar date in Asia/Karachi, so the voucher is payable until the end of 24 December 2026 PKT.
-- Pause the issued-field lock and the updated_at trigger so that no other voucher field changes.
ALTER TABLE vouchers DISABLE TRIGGER vouchers_enforce_lifecycle;
--> statement-breakpoint
ALTER TABLE vouchers DISABLE TRIGGER vouchers_set_updated_at;
--> statement-breakpoint
UPDATE vouchers SET due_date = DATE '2026-12-24' WHERE due_date <> DATE '2026-12-24';
--> statement-breakpoint
ALTER TABLE vouchers ENABLE TRIGGER vouchers_set_updated_at;
--> statement-breakpoint
ALTER TABLE vouchers ENABLE TRIGGER vouchers_enforce_lifecycle;
