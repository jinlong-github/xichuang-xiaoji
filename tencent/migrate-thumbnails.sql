ALTER TABLE access_photos ADD COLUMN IF NOT EXISTS thumb_size integer;
CREATE INDEX IF NOT EXISTS access_notes_created_idx ON access_notes (created_at,id);
