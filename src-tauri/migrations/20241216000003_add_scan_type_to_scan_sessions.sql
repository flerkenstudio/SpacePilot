-- Add scan_type column to scan_sessions
-- scan_type records the type of scan performed (full, quick, incremental).
-- Defaults to 'full' for backward compatibility with existing databases.

ALTER TABLE scan_sessions
    ADD COLUMN scan_type TEXT NOT NULL DEFAULT 'full';
