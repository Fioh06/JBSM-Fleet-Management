-- Additive migration: allow documents to be archived against an Armada without a fake Maintenance/Keluhan record.
ALTER TABLE attachments ADD COLUMN IF NOT EXISTS fleet_plate VARCHAR(30) NULL;
ALTER TABLE attachments ALTER COLUMN entity_no TYPE VARCHAR(100);
CREATE INDEX IF NOT EXISTS idx_attachment_fleet_plate ON attachments(fleet_plate);
