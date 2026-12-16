-- Add content_hash and file_index columns to file_records
-- content_hash: BLAKE3 content hash for change detection and TOCTOU protection (nullable: Quick scans don't compute it)
-- file_index: Windows file index (inode) for hard-link awareness in duplicate detection (nullable)

ALTER TABLE file_records
    ADD COLUMN content_hash TEXT;

ALTER TABLE file_records
    ADD COLUMN file_index INTEGER;

CREATE INDEX IF NOT EXISTS idx_file_records_content_hash ON file_records(content_hash);
CREATE INDEX IF NOT EXISTS idx_file_records_file_index ON file_records(file_index);
