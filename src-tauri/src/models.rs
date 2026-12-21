use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Drive {
    pub letter: String,
    pub label: String,
    pub filesystem: String,
    pub total_space: u64,
    pub used_space: u64,
    pub free_space: u64,
    pub drive_type: DriveType,
    pub is_accessible: bool,
    pub is_system_drive: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum DriveType {
    Fixed,
    Removable,
    Network,
    CdRom,
    Unknown,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScanProgress {
    pub stage: ScanStage,
    pub current_path: String,
    pub files_scanned: u64,
    pub directories_scanned: u64,
    pub total_size: u64,
    pub errors: u64,
    pub start_time: i64,
    pub estimated_time_remaining: Option<u64>,
    #[serde(default)]
    pub current_drive: Option<String>,
    #[serde(default)]
    pub current_is_directory: Option<bool>,
    #[serde(default)]
    pub files_per_second: Option<f64>,
    #[serde(default)]
    pub bytes_per_second: Option<f64>,
    #[serde(default)]
    pub drives_completed: Option<u32>,
    #[serde(default)]
    pub total_drives: Option<u32>,
    #[serde(default)]
    pub files_hashed: Option<u64>,
    #[serde(default)]
    pub timestamp_ms: Option<i64>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ScanStage {
    Initializing,
    Discovering,
    Scanning,
    Hashing,
    Analyzing,
    Saving,
    Completed,
    Cancelled,
    Failed,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FileRecord {
    pub id: Option<i64>,
    pub path: String,
    pub name: String,
    pub size: u64,
    pub extension: String,
    pub category: FileCategory,
    pub created_at: i64,
    pub modified_at: i64,
    pub accessed_at: i64,
    pub is_directory: bool,
    pub parent_path: String,
    pub drive_letter: String,
    pub scan_session_id: i64,
    /// BLAKE3 content hash for change detection (populated for Full scans, None for Quick).
    pub content_hash: Option<String>,
    /// Windows file index (inode) for hard-link awareness; 0 when not captured (non-Windows).
    pub file_index: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FolderRecord {
    pub id: Option<i64>,
    pub path: String,
    pub name: String,
    pub size: u64,
    pub file_count: u64,
    pub directory_count: u64,
    pub modified_at: i64,
    pub parent_path: String,
    pub drive_letter: String,
    pub scan_session_id: i64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum FileCategory {
    Images,
    Videos,
    Audio,
    Documents,
    Archives,
    Applications,
    Development,
    Temporary,
    System,
    Other,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScanSession {
    pub id: Option<i64>,
    pub drive_letters: Vec<String>,
    pub started_at: i64,
    pub completed_at: Option<i64>,
    pub status: ScanSessionStatus,
    pub total_files: u64,
    pub total_directories: u64,
    pub total_size: u64,
    pub error_count: u64,
    /// Type of scan performed.
    pub scan_type: ScanType,
}

/// Result of an incremental scan, detailing what changed since the previous scan.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IncrementalScanResult {
    pub new_files: Vec<FileRecord>,
    pub modified_files: Vec<FileRecord>,
    pub deleted_files: Vec<FileRecord>,
    pub renamed_files: Vec<RenamedFile>,
    pub unchanged_count: u64,
    pub total_changes: u64,
}

/// A file that was detected as renamed (same content hash, different path).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RenamedFile {
    pub old_path: String,
    pub new_path: String,
    pub content_hash: String,
    pub size: u64,
}

/// Type of change detected for a single file.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum FileChangeType {
    New,
    Modified,
    Deleted,
    Renamed,
    Unchanged,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ScanSessionStatus {
    Running,
    Completed,
    Cancelled,
    Failed,
}

/// Type of scan to perform.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ScanType {
    /// Scan all files from scratch (existing behavior).
    Full,
    /// Scan only file metadata (size, timestamps) without content hashing — fast.
    Quick,
    /// Compare against previous scan and only process new/modified/deleted files.
    Incremental,
}

impl Default for ScanType {
    fn default() -> Self {
        ScanType::Full
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CategoryStats {
    pub category: FileCategory,
    pub count: u64,
    pub total_size: u64,
    pub percentage: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LargeFile {
    pub path: String,
    pub name: String,
    pub size: u64,
    pub extension: String,
    pub category: FileCategory,
    pub modified_at: i64,
    pub parent_path: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DuplicateGroup {
    pub id: Option<i64>,
    pub hash: String,
    pub size: u64,
    pub file_count: u32,
    pub files: Vec<DuplicateFile>,
    pub potential_reclaimable: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DuplicateFile {
    pub path: String,
    pub name: String,
    pub size: u64,
    pub modified_at: i64,
    pub hash: String,
    /// Windows file index (inode) for hard-link awareness; 0 when not captured.
    pub file_index: u64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum RiskLevel {
    Green,
    Yellow,
    Red,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Recommendation {
    pub id: Option<i64>,
    pub rec_type: RecommendationType,
    pub path: String,
    pub name: String,
    pub size: u64,
    pub category: FileCategory,
    pub risk_level: RiskLevel,
    pub reason: String,
    pub description: String,
    pub estimated_reclaimable: u64,
    pub is_eligible: bool,
    pub scan_session_id: i64,
    pub metadata: Option<serde_json::Value>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RecommendationType {
    TemporaryFiles,
    AppCache,
    CrashDumps,
    OldLogs,
    InstallerFiles,
    BrowserCache,
    RecycleBin,
    DuplicateFiles,
    LargeFiles,
    OldDownloads,
    EmptyFolders,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CleanupOperation {
    pub id: Option<i64>,
    pub scan_session_id: i64,
    pub started_at: i64,
    pub completed_at: Option<i64>,
    pub status: CleanupStatus,
    pub total_selected: u32,
    pub total_size: u64,
    pub succeeded_count: u32,
    pub failed_count: u32,
    pub method: CleanupMethod,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum CleanupStatus {
    Pending,
    Running,
    Completed,
    Failed,
    Partial,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum CleanupMethod {
    RecycleBin,
    Quarantine,
    Permanent,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CleanupItem {
    pub id: Option<i64>,
    pub operation_id: i64,
    pub path: String,
    pub name: String,
    pub size: u64,
    pub status: CleanupItemStatus,
    pub error: Option<String>,
    pub original_path: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum CleanupItemStatus {
    Pending,
    Success,
    Failed,
    Skipped,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct QuarantineRecord {
    pub id: Option<i64>,
    pub original_path: String,
    pub quarantine_path: String,
    pub name: String,
    pub size: u64,
    pub deleted_at: i64,
    pub cleanup_operation_id: i64,
    pub metadata: Option<serde_json::Value>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UserSettings {
    pub theme: Theme,
    pub scan_hidden_files: bool,
    pub scan_system_files: bool,
    pub excluded_paths: Vec<String>,
    pub large_file_thresholds: Vec<u64>,
    pub include_removable_drives: bool,
    pub include_network_drives: bool,
    pub auto_refresh_drives: bool,
    pub quarantine_location: String,
    pub max_quarantine_size: u64,
    pub confirm_before_cleanup: bool,
    pub show_protected_files: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Theme {
    Dark,
    Light,
    System,
}

impl Default for UserSettings {
    fn default() -> Self {
        Self {
            theme: Theme::Dark,
            scan_hidden_files: false,
            scan_system_files: false,
            excluded_paths: Vec::new(),
            large_file_thresholds: vec![
                100 * 1024 * 1024,
                500 * 1024 * 1024,
                1024 * 1024 * 1024,
                5 * 1024 * 1024 * 1024,
            ],
            include_removable_drives: false,
            include_network_drives: false,
            auto_refresh_drives: true,
            quarantine_location: String::new(),
            max_quarantine_size: 10 * 1024 * 1024 * 1024,
            confirm_before_cleanup: true,
            show_protected_files: false,
        }
    }
}
