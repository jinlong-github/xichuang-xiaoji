ALTER TABLE access_photos ADD COLUMN thumb_size integer;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS access_notes_created_idx ON access_notes (created_at,id);
