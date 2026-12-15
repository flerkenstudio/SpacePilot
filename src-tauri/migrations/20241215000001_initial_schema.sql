-- Initial schema for SpacePilot

CREATE TABLE IF NOT EXISTS scan_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    drive_letters TEXT NOT NULL,
    started_at INTEGER NOT NULL,
    completed_at INTEGER,
    status TEXT NOT NULL,
    total_files INTEGER NOT NULL DEFAULT 0,
    total_directories INTEGER NOT NULL DEFAULT 0,
    total_size INTEGER NOT NULL DEFAULT 0,
    error_count INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_scan_sessions_started_at ON scan_sessions(started_at DESC);
CREATE INDEX IF NOT EXISTS idx_scan_sessions_status ON scan_sessions(status);

CREATE TABLE IF NOT EXISTS file_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    path TEXT NOT NULL,
    name TEXT NOT NULL,
    size INTEGER NOT NULL,
    extension TEXT NOT NULL,
    category TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    modified_at INTEGER NOT NULL,
    accessed_at INTEGER NOT NULL,
    is_directory INTEGER NOT NULL DEFAULT 0,
    parent_path TEXT NOT NULL,
    drive_letter TEXT NOT NULL,
    scan_session_id INTEGER NOT NULL,
    FOREIGN KEY (scan_session_id) REFERENCES scan_sessions(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_file_records_scan_session ON file_records(scan_session_id);
CREATE INDEX IF NOT EXISTS idx_file_records_category ON file_records(category);
CREATE INDEX IF NOT EXISTS idx_file_records_size ON file_records(size DESC);
CREATE INDEX IF NOT EXISTS idx_file_records_is_directory ON file_records(is_directory);
CREATE INDEX IF NOT EXISTS idx_file_records_drive_letter ON file_records(drive_letter);

CREATE TABLE IF NOT EXISTS folder_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    path TEXT NOT NULL,
    name TEXT NOT NULL,
    size INTEGER NOT NULL,
    file_count INTEGER NOT NULL DEFAULT 0,
    directory_count INTEGER NOT NULL DEFAULT 0,
    modified_at INTEGER NOT NULL,
    parent_path TEXT NOT NULL,
    drive_letter TEXT NOT NULL,
    scan_session_id INTEGER NOT NULL,
    FOREIGN KEY (scan_session_id) REFERENCES scan_sessions(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_folder_records_scan_session ON folder_records(scan_session_id);
CREATE INDEX IF NOT EXISTS idx_folder_records_size ON folder_records(size DESC);
CREATE INDEX IF NOT EXISTS idx_folder_records_drive_letter ON folder_records(drive_letter);

CREATE TABLE IF NOT EXISTS recommendations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    rec_type TEXT NOT NULL,
    path TEXT NOT NULL,
    name TEXT NOT NULL,
    size INTEGER NOT NULL,
    category TEXT NOT NULL,
    risk_level TEXT NOT NULL,
    reason TEXT NOT NULL,
    description TEXT NOT NULL,
    estimated_reclaimable INTEGER NOT NULL,
    is_eligible INTEGER NOT NULL DEFAULT 1,
    scan_session_id INTEGER NOT NULL,
    metadata TEXT,
    FOREIGN KEY (scan_session_id) REFERENCES scan_sessions(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_recommendations_scan_session ON recommendations(scan_session_id);
CREATE INDEX IF NOT EXISTS idx_recommendations_risk_level ON recommendations(risk_level);
CREATE INDEX IF NOT EXISTS idx_recommendations_is_eligible ON recommendations(is_eligible);
CREATE INDEX IF NOT EXISTS idx_recommendations_rec_type ON recommendations(rec_type);

CREATE TABLE IF NOT EXISTS cleanup_operations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    scan_session_id INTEGER NOT NULL,
    started_at INTEGER NOT NULL,
    completed_at INTEGER,
    status TEXT NOT NULL,
    total_selected INTEGER NOT NULL DEFAULT 0,
    total_size INTEGER NOT NULL DEFAULT 0,
    succeeded_count INTEGER NOT NULL DEFAULT 0,
    failed_count INTEGER NOT NULL DEFAULT 0,
    method TEXT NOT NULL,
    FOREIGN KEY (scan_session_id) REFERENCES scan_sessions(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_cleanup_operations_started_at ON cleanup_operations(started_at DESC);

CREATE TABLE IF NOT EXISTS cleanup_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    operation_id INTEGER NOT NULL,
    path TEXT NOT NULL,
    name TEXT NOT NULL,
    size INTEGER NOT NULL,
    status TEXT NOT NULL,
    error TEXT,
    original_path TEXT,
    FOREIGN KEY (operation_id) REFERENCES cleanup_operations(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_cleanup_items_operation ON cleanup_items(operation_id);

CREATE TABLE IF NOT EXISTS quarantine_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    original_path TEXT NOT NULL,
    quarantine_path TEXT NOT NULL,
    name TEXT NOT NULL,
    size INTEGER NOT NULL,
    deleted_at INTEGER NOT NULL,
    cleanup_operation_id INTEGER NOT NULL,
    metadata TEXT,
    FOREIGN KEY (cleanup_operation_id) REFERENCES cleanup_operations(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_quarantine_records_deleted_at ON quarantine_records(deleted_at DESC);
CREATE INDEX IF NOT EXISTS idx_quarantine_records_operation ON quarantine_records(cleanup_operation_id);

CREATE TABLE IF NOT EXISTS user_settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    theme TEXT NOT NULL DEFAULT 'dark',
    scan_hidden_files INTEGER NOT NULL DEFAULT 0,
    scan_system_files INTEGER NOT NULL DEFAULT 0,
    excluded_paths TEXT NOT NULL DEFAULT '[]',
    large_file_thresholds TEXT NOT NULL DEFAULT '[104857600,524288000,1073741824,5368709120]',
    include_removable_drives INTEGER NOT NULL DEFAULT 0,
    include_network_drives INTEGER NOT NULL DEFAULT 0,
    auto_refresh_drives INTEGER NOT NULL DEFAULT 1,
    quarantine_location TEXT NOT NULL DEFAULT '',
    max_quarantine_size INTEGER NOT NULL DEFAULT 10737418240,
    confirm_before_cleanup INTEGER NOT NULL DEFAULT 1,
    show_protected_files INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now'))
);

-- Trigger to update updated_at timestamp
CREATE TRIGGER IF NOT EXISTS update_user_settings_timestamp
AFTER UPDATE ON user_settings
BEGIN
    UPDATE user_settings SET updated_at = strftime('%s', 'now') WHERE id = 1;
END;