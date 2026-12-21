export interface Drive {
  letter: string;
  label: string;
  filesystem: string;
  total_space: number;
  used_space: number;
  free_space: number;
  drive_type: 'fixed' | 'removable' | 'network' | 'cdrom' | 'unknown';
  is_accessible: boolean;
  is_system_drive: boolean;
}

export type ScanStage =
  | 'initializing'
  | 'discovering'
  | 'scanning'
  | 'hashing'
  | 'analyzing'
  | 'saving'
  | 'completed'
  | 'cancelled'
  | 'failed';

export interface ScanProgress {
  stage: ScanStage;
  current_path: string;
  files_scanned: number;
  directories_scanned: number;
  total_size: number;
  errors: number;
  start_time: number;
  estimated_time_remaining?: number;
  current_drive?: string;
  current_is_directory?: boolean;
  files_per_second?: number;
  bytes_per_second?: number;
  drives_completed?: number;
  total_drives?: number;
  files_hashed?: number;
  timestamp_ms?: number;
}

export interface ScanActivityPoint {
  timestamp_ms: number;
  files_scanned: number;
  directories_scanned: number;
  total_size: number;
  files_per_second: number | null;
}

export interface ScanPathEntry {
  path: string;
  is_directory: boolean;
  stage: ScanStage;
}

export interface FileRecord {
  id?: number;
  path: string;
  name: string;
  size: number;
  extension: string;
  category: FileCategory;
  created_at: number;
  modified_at: number;
  accessed_at: number;
  is_directory: boolean;
  parent_path: string;
  drive_letter: string;
  scan_session_id: number;
  content_hash?: string;
}

export interface FolderRecord {
  id?: number;
  path: string;
  name: string;
  size: number;
  file_count: number;
  directory_count: number;
  modified_at: number;
  parent_path: string;
  drive_letter: string;
  scan_session_id: number;
}

export type FileCategory = 
  | 'images'
  | 'videos'
  | 'audio'
  | 'documents'
  | 'archives'
  | 'applications'
  | 'development'
  | 'temporary'
  | 'system'
  | 'other';

export interface ScanSession {
  id?: number;
  drive_letters: string[];
  started_at: number;
  completed_at?: number;
  status: 'running' | 'completed' | 'cancelled' | 'failed';
  total_files: number;
  total_directories: number;
  total_size: number;
  error_count: number;
  scan_type?: 'full' | 'quick' | 'incremental';
}

export interface CategoryStats {
  category: FileCategory;
  count: number;
  total_size: number;
  percentage: number;
}

export interface LargeFile {
  path: string;
  name: string;
  size: number;
  extension: string;
  category: FileCategory;
  modified_at: number;
  parent_path: string;
}

export interface DuplicateGroup {
  id?: number;
  hash: string;
  size: number;
  file_count: number;
  files: DuplicateFile[];
  potential_reclaimable: number;
}

export interface DuplicateFile {
  path: string;
  name: string;
  size: number;
  modified_at: number;
  hash: string;
  file_index?: number;
}

export type RiskLevel = 'green' | 'yellow' | 'red';

export interface Recommendation {
  id?: number;
  rec_type: RecommendationType;
  path: string;
  name: string;
  size: number;
  category: FileCategory;
  risk_level: RiskLevel;
  reason: string;
  description: string;
  estimated_reclaimable: number;
  is_eligible: boolean;
  scan_session_id: number;
  metadata?: Record<string, unknown>;
}

export type RecommendationType = 
  | 'temporary_files'
  | 'app_cache'
  | 'crash_dumps'
  | 'old_logs'
  | 'installer_files'
  | 'browser_cache'
  | 'recycle_bin'
  | 'duplicate_files'
  | 'large_files'
  | 'old_downloads'
  | 'empty_folders';

export interface CleanupOperation {
  id?: number;
  scan_session_id: number;
  started_at: number;
  completed_at?: number;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'partial';
  total_selected: number;
  total_size: number;
  succeeded_count: number;
  failed_count: number;
  method: 'recycle_bin' | 'quarantine' | 'permanent';
}

export interface CleanupItem {
  id?: number;
  operation_id: number;
  path: string;
  name: string;
  size: number;
  status: 'pending' | 'success' | 'failed' | 'skipped';
  error?: string;
  original_path?: string;
}

export interface QuarantineRecord {
  id?: number;
  original_path: string;
  quarantine_path: string;
  name: string;
  size: number;
  deleted_at: number;
  cleanup_operation_id: number;
  metadata?: Record<string, unknown>;
}

export interface UserSettings {
  theme: 'dark' | 'light' | 'system';
  scan_hidden_files: boolean;
  scan_system_files: boolean;
  excluded_paths: string[];
  large_file_thresholds: number[];
  include_removable_drives: boolean;
  include_network_drives: boolean;
  auto_refresh_drives: boolean;
  quarantine_location: string;
  max_quarantine_size: number;
  confirm_before_cleanup: boolean;
  show_protected_files: boolean;
}

export interface FolderNode {
  path: string;
  name: string;
  size: number;
  file_count: number;
  directory_count: number;
  modified_at: number;
  parent_path: string;
  children: FolderNode[];
}

export interface ExtensionStat {
  extension: string;
  count: number;
  total_size: number;
}

export interface IncrementalScanResult {
  new_files: FileRecord[];
  modified_files: FileRecord[];
  deleted_files: FileRecord[];
  renamed_files: RenamedFile[];
  unchanged_count: number;
  total_changes: number;
}

export interface RenamedFile {
  old_path: string;
  new_path: string;
  content_hash: string;
  size: number;
}

export type FileChangeType = 'new' | 'modified' | 'deleted' | 'renamed' | 'unchanged';

export interface AppState {
  drives: Drive[];
  selected_drives: string[];
  scan_progress: ScanProgress | null;
  current_session: ScanSession | null;
  category_stats: CategoryStats[];
  large_files: LargeFile[];
  duplicate_groups: DuplicateGroup[];
  recommendations: Recommendation[];
  selected_recommendations: Set<number>;
  cleanup_history: CleanupOperation[];
  settings: UserSettings;
  is_scanning: boolean;
  last_error: string | null;
  scan_activity: ScanActivityPoint[];
  recent_scan_paths: ScanPathEntry[];
  reduced_motion: boolean;
}

export type UnlistenFn = () => void;