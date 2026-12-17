pub mod drive;
pub mod progress;

pub use progress::ProgressTracker;

use crate::models::*;
use crate::safety::{get_file_index, SafetyEngine};
use crate::storage::Database;
use anyhow::Result;
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::{mpsc, RwLock};
use walkdir::WalkDir;

#[cfg(windows)]
fn is_reparse_point(path: &std::path::Path) -> bool {
    use std::os::windows::fs::MetadataExt;
    // symlink_metadata() does NOT follow symlinks/junctions, so it reports the
    // link's own FILE_ATTRIBUTE_REPARSE_POINT (0x400) rather than the target's.
    if let Ok(metadata) = path.symlink_metadata() {
        let file_attributes = metadata.file_attributes();
        return file_attributes & 0x400 != 0;
    }
    false
}

#[cfg(not(windows))]
fn is_reparse_point(_path: &std::path::Path) -> bool {
    false
}

/// Compute BLAKE3 content hash of a file for change detection.
fn compute_content_hash(path: &std::path::Path) -> Option<String> {
    use std::fs::File;
    use std::io::{BufReader, Read};

    let file = File::open(path).ok()?;
    let mut reader = BufReader::new(file);
    let mut hasher = blake3::Hasher::new();
    let mut buffer = [0u8; 128 * 1024];

    loop {
        let bytes_read = reader.read(&mut buffer).ok()?;
        if bytes_read == 0 {
            break;
        }
        hasher.update(&buffer[..bytes_read]);
    }

    Some(hasher.finalize().to_hex().to_string())
}

pub struct Scanner {
    db: Arc<Database>,
    progress_tx: mpsc::UnboundedSender<ScanProgress>,
    is_cancelled: Arc<RwLock<bool>>,
}

impl Scanner {
    pub fn new(
        db: Arc<Database>,
        progress_tx: mpsc::UnboundedSender<ScanProgress>,
    ) -> (Self, mpsc::UnboundedSender<()>) {
        let (cancel_tx, _cancel_rx) = mpsc::unbounded_channel();
        let scanner = Self {
            db,
            progress_tx,
            is_cancelled: Arc::new(RwLock::new(false)),
        };
        (scanner, cancel_tx)
    }

    pub async fn scan_drives(
        &self,
        drive_letters: Vec<String>,
        session_id: i64,
        scan_type: ScanType,
    ) -> Result<ScanSession> {
        let mut session = ScanSession {
            id: Some(session_id),
            drive_letters: drive_letters.clone(),
            started_at: chrono::Utc::now().timestamp(),
            completed_at: None,
            status: ScanSessionStatus::Running,
            total_files: 0,
            total_directories: 0,
            total_size: 0,
            error_count: 0,
            scan_type,
        };

        self.send_progress(ScanProgress {
            stage: ScanStage::Initializing,
            current_path: String::new(),
            files_scanned: 0,
            directories_scanned: 0,
            total_size: 0,
            errors: 0,
            start_time: session.started_at,
            estimated_time_remaining: None,
        })
        .await;

        let mut all_files = Vec::new();
        let mut all_folders = Vec::new();
        let mut total_errors = 0u64;

        // For incremental scans, load the previous completed session's records for comparison.
        let previous_records: Option<HashMap<String, FileRecord>> = if scan_type
            == ScanType::Incremental
        {
            match self.db.get_latest_completed_session(&drive_letters).await? {
                Some(prev_session) => {
                    let prev_id = prev_session.id.unwrap_or(0);
                    let records = self.db.get_file_records_for_session(prev_id).await?;
                    Some(records.into_iter().map(|r| (r.path.clone(), r)).collect())
                }
                None => {
                    // No previous session — fall back to a full scan.
                    tracing::warn!("No previous completed scan found for incremental scan; falling back to full scan");
                    None
                }
            }
        } else {
            None
        };

        let settings = self.db.get_user_settings().await.unwrap_or_default();
        let safety = SafetyEngine::new();

        for drive_letter in &drive_letters {
            if self.is_cancelled().await {
                session.status = ScanSessionStatus::Cancelled;
                break;
            }

            let drive_path = format!("{}:\\", drive_letter);
            let (files, folders, errors) = self
                .scan_drive(
                    &drive_path,
                    session_id,
                    scan_type,
                    previous_records.as_ref(),
                    &settings,
                    &safety,
                )
                .await?;

            session.total_files += files.len() as u64;
            session.total_directories += folders.len() as u64;
            all_files.extend(files);
            all_folders.extend(folders);
            total_errors += errors;
        }

        // For incremental scans: detect deleted and renamed files.
        if scan_type == ScanType::Incremental {
            if let Some(ref prev_map) = previous_records {
                let seen_paths: HashMap<&String, &FileRecord> =
                    all_files.iter().map(|f| (&f.path, f)).collect();

                // Deleted: in previous scan but not on disk now.
                let mut deleted = Vec::new();
                for (path, prev_record) in prev_map {
                    if !seen_paths.contains_key(path) {
                        deleted.push(prev_record.clone());
                    }
                }

                // Renamed: same content hash, different path.
                let mut new_by_hash: HashMap<&str, &FileRecord> = HashMap::new();
                for f in &all_files {
                    if let Some(ref hash) = f.content_hash {
                        new_by_hash.insert(hash.as_str(), f);
                    }
                }
                let mut renamed = Vec::new();
                for del in &deleted {
                    if let Some(ref hash) = del.content_hash {
                        if let Some(new_rec) = new_by_hash.get(hash.as_str()) {
                            if new_rec.path != del.path {
                                renamed.push(RenamedFile {
                                    old_path: del.path.clone(),
                                    new_path: new_rec.path.clone(),
                                    content_hash: hash.clone(),
                                    size: del.size,
                                });
                            }
                        }
                    }
                }

                // Delete stale records from DB.
                let keep_paths: Vec<String> = all_files.iter().map(|f| f.path.clone()).collect();
                let _deleted_count = self
                    .db
                    .delete_stale_file_records(session_id, &keep_paths)
                    .await?;

                tracing::info!(
                    "Incremental scan: {} new/modified, {} deleted, {} renamed, {} unchanged",
                    all_files.len(),
                    deleted.len(),
                    renamed.len(),
                    prev_map.len().saturating_sub(deleted.len())
                );
            }
        }

        if !self.is_cancelled().await {
            self.send_progress(ScanProgress {
                stage: ScanStage::Analyzing,
                current_path: String::new(),
                files_scanned: session.total_files,
                directories_scanned: session.total_directories,
                total_size: session.total_size,
                errors: total_errors,
                start_time: session.started_at,
                estimated_time_remaining: None,
            })
            .await;

            if !all_files.is_empty() {
                self.db.insert_file_records(&all_files).await?;
            }

            if !all_folders.is_empty() {
                self.db.insert_folder_records(&all_folders).await?;
            }

            session.total_size = all_files.iter().map(|f| f.size).sum();
            session.error_count = total_errors;
            session.status = ScanSessionStatus::Completed;
            session.completed_at = Some(chrono::Utc::now().timestamp());
        } else {
            session.status = ScanSessionStatus::Cancelled;
            session.completed_at = Some(chrono::Utc::now().timestamp());
        }

        self.db.update_scan_session(&session).await?;

        self.send_progress(ScanProgress {
            stage: session.status.into(),
            current_path: String::new(),
            files_scanned: session.total_files,
            directories_scanned: session.total_directories,
            total_size: session.total_size,
            errors: session.error_count,
            start_time: session.started_at,
            estimated_time_remaining: None,
        })
        .await;

        Ok(session)
    }

    async fn scan_drive(
        &self,
        root_path: &str,
        session_id: i64,
        scan_type: ScanType,
        previous_records: Option<&HashMap<String, FileRecord>>,
        settings: &UserSettings,
        safety: &SafetyEngine,
    ) -> Result<(Vec<FileRecord>, Vec<FolderRecord>, u64)> {
        let mut files = Vec::new();
        let mut folders = Vec::new();
        let mut errors = 0u64;
        let mut file_count = 0u64;
        let mut dir_count = 0u64;
        let start_time = std::time::Instant::now();

        let walker = WalkDir::new(root_path)
            .follow_links(false)
            .same_file_system(true)
            .into_iter();

        for entry in walker.filter_entry(|e| !self.should_skip_entry(e, settings, safety)) {
            if self.is_cancelled().await {
                break;
            }

            match entry {
                Ok(entry) => {
                    let path = entry.path();
                    let metadata = match entry.metadata() {
                        Ok(m) => m,
                        Err(_) => {
                            errors += 1;
                            continue;
                        }
                    };

                    let is_dir = metadata.is_dir();
                    let name = path
                        .file_name()
                        .and_then(|n| n.to_str())
                        .unwrap_or("")
                        .to_string();

                    let parent_path = path
                        .parent()
                        .and_then(|p| p.to_str())
                        .unwrap_or("")
                        .to_string();

                    let drive_letter = root_path.chars().next().unwrap_or('C').to_string();

                    let size = if is_dir { 0 } else { metadata.len() };
                    let modified_at = metadata
                        .modified()
                        .ok()
                        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                        .map(|d| d.as_secs() as i64)
                        .unwrap_or(0);
                    let created_at = metadata
                        .created()
                        .ok()
                        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                        .map(|d| d.as_secs() as i64)
                        .unwrap_or(modified_at);
                    let accessed_at = metadata
                        .accessed()
                        .ok()
                        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                        .map(|d| d.as_secs() as i64)
                        .unwrap_or(modified_at);

                    let extension = if is_dir {
                        String::new()
                    } else {
                        path.extension()
                            .and_then(|e| e.to_str())
                            .unwrap_or("")
                            .to_lowercase()
                    };

                    let category = if is_dir {
                        FileCategory::Other
                    } else {
                        categorize_file(&extension)
                    };

                    let path_str = path.to_string_lossy().to_string();

                    // For incremental scans: skip unchanged files.
                    let content_hash = if scan_type == ScanType::Incremental {
                        if let Some(prev_map) = previous_records {
                            if let Some(prev) = prev_map.get(&path_str) {
                                // Same path, same size, same mtime → unchanged, skip content hash.
                                if prev.size == size && prev.modified_at == modified_at {
                                    // Unchanged — reuse previous content hash, don't re-read file.
                                    let reuse_hash = prev.content_hash.clone();
                                    file_count += 1;

                                    if file_count % 1000 == 0 {
                                        self.send_progress(ScanProgress {
                                            stage: ScanStage::Scanning,
                                            current_path: path_str.clone(),
                                            files_scanned: file_count,
                                            directories_scanned: dir_count,
                                            total_size: files
                                                .iter()
                                                .map(|f: &FileRecord| f.size)
                                                .sum::<u64>()
                                                + folders
                                                    .iter()
                                                    .map(|f: &FolderRecord| f.size)
                                                    .sum::<u64>(),
                                            errors,
                                            start_time: start_time.elapsed().as_secs() as i64,
                                            estimated_time_remaining: None,
                                        })
                                        .await;
                                    }

                                    files.push(FileRecord {
                                        id: None,
                                        path: path_str.clone(),
                                        name,
                                        size,
                                        extension,
                                        category,
                                        created_at,
                                        modified_at,
                                        accessed_at,
                                        is_directory: false,
                                        parent_path,
                                        drive_letter,
                                        scan_session_id: session_id,
                                        file_index: get_file_index(path),
                                        content_hash: reuse_hash,
                                    });
                                    continue;
                                }
                            }
                        }
                        // New or modified file — compute content hash.
                        compute_content_hash(path)
                    } else if scan_type == ScanType::Full {
                        compute_content_hash(path)
                    } else {
                        // Quick scan — no content hash.
                        None
                    };

                    if is_dir {
                        dir_count += 1;
                        folders.push(FolderRecord {
                            id: None,
                            path: path_str.clone(),
                            name,
                            size: 0,
                            file_count: 0,
                            directory_count: 0,
                            modified_at,
                            parent_path,
                            drive_letter,
                            scan_session_id: session_id,
                        });
                    } else {
                        file_count += 1;
                        files.push(FileRecord {
                            id: None,
                            path: path_str.clone(),
                            name,
                            size,
                            extension,
                            category,
                            created_at,
                            modified_at,
                            accessed_at,
                            is_directory: false,
                            parent_path,
                            drive_letter,
                            scan_session_id: session_id,
                            file_index: get_file_index(path),
                            content_hash,
                        });
                    }

                    if file_count % 1000 == 0 {
                        self.send_progress(ScanProgress {
                            stage: ScanStage::Scanning,
                            current_path: path_str,
                            files_scanned: file_count,
                            directories_scanned: dir_count,
                            total_size: files.iter().map(|f: &FileRecord| f.size).sum::<u64>()
                                + folders.iter().map(|f: &FolderRecord| f.size).sum::<u64>(),
                            errors,
                            start_time: start_time.elapsed().as_secs() as i64,
                            estimated_time_remaining: None,
                        })
                        .await;
                    }
                }
                Err(e) => {
                    errors += 1;
                    tracing::warn!("WalkDir error: {}", e);
                }
            }
        }

        self.calculate_folder_sizes(&mut folders, &files);

        Ok((files, folders, errors))
    }

    fn calculate_folder_sizes(&self, folders: &mut [FolderRecord], files: &[FileRecord]) {
        let folder_map: std::collections::HashMap<String, usize> = folders
            .iter()
            .enumerate()
            .map(|(i, f)| (f.path.clone(), i))
            .collect();

        for file in files {
            let mut current = file.parent_path.clone();
            while !current.is_empty() {
                if let Some(&idx) = folder_map.get(&current) {
                    folders[idx].size += file.size;
                    folders[idx].file_count += 1;
                } else {
                    break;
                }
                current = std::path::Path::new(&current)
                    .parent()
                    .and_then(|p| p.to_str())
                    .unwrap_or("")
                    .to_string();
            }
        }

        let mut dir_counts = vec![0u64; folders.len()];
        for (i, folder) in folders.iter().enumerate() {
            let mut dir_count = 0u64;
            for other in folders.iter() {
                if other.parent_path == folder.path {
                    dir_count += 1;
                }
            }
            dir_counts[i] = dir_count;
        }
        for (i, folder) in folders.iter_mut().enumerate() {
            folder.directory_count = dir_counts[i];
        }
    }

    fn should_skip_entry(
        &self,
        entry: &walkdir::DirEntry,
        settings: &UserSettings,
        safety: &SafetyEngine,
    ) -> bool {
        let path = entry.path();

        if is_reparse_point(path) {
            return true;
        }

        let path_str = path.to_string_lossy();
        if safety.is_path_excluded(&path_str, &settings.excluded_paths) {
            return true;
        }

        if !settings.scan_system_files && entry.depth() > 0 && safety.is_system_directory(&path_str)
        {
            return true;
        }

        if let Some(name) = path.file_name().and_then(|n| n.to_str()) {
            if !settings.scan_hidden_files && name.starts_with('.') && name != "." && name != ".." {
                return true;
            }

            if name == "$RECYCLE.BIN"
                || name == "System Volume Information"
                || name == "Recovery"
                || name == "$Windows.~BT"
                || name == "$Windows.~WS"
                || name == "Windows.old"
            {
                return true;
            }
        }

        false
    }

    async fn send_progress(&self, progress: ScanProgress) {
        let _ = self.progress_tx.send(progress);
    }

    pub async fn cancel(&self) {
        *self.is_cancelled.write().await = true;
    }

    async fn is_cancelled(&self) -> bool {
        *self.is_cancelled.read().await
    }
}

fn categorize_file(extension: &str) -> FileCategory {
    match extension {
        "jpg" | "jpeg" | "png" | "gif" | "bmp" | "tiff" | "tif" | "webp" | "heic" | "heif"
        | "svg" | "ico" | "raw" | "cr2" | "nef" | "arw" | "dng" => FileCategory::Images,
        "mp4" | "mkv" | "avi" | "mov" | "wmv" | "flv" | "webm" | "m4v" | "mpg" | "mpeg" | "3gp"
        | "ogv" | "ts" | "m2ts" => FileCategory::Videos,
        "mp3" | "wav" | "flac" | "aac" | "ogg" | "wma" | "m4a" | "opus" | "aiff" | "alac"
        | "amr" => FileCategory::Audio,
        "pdf" | "doc" | "docx" | "txt" | "rtf" | "odt" | "xls" | "xlsx" | "ppt" | "pptx"
        | "csv" | "md" | "tex" | "epub" => FileCategory::Documents,
        "zip" | "rar" | "7z" | "tar" | "gz" | "bz2" | "xz" | "iso" | "cab" | "zst" | "lz4" => {
            FileCategory::Archives
        }
        "exe" | "msi" | "dll" | "sys" | "bat" | "cmd" | "ps1" | "app" | "apk" | "deb" | "rpm" => {
            FileCategory::Applications
        }
        "rs" | "py" | "js" | "jsx" | "tsx" | "java" | "cpp" | "c" | "h" | "hpp" | "cs" | "go"
        | "rb" | "php" | "swift" | "kt" | "scala" | "clj" | "hs" | "ml" | "fs" | "vb" | "sql"
        | "html" | "css" | "scss" | "json" | "xml" | "yaml" | "yml" | "toml" | "ini" | "cfg"
        | "conf" | "sh" | "bash" | "zsh" | "fish" | "dockerfile" | "makefile" | "cmake"
        | "gradle" | "maven" | "npm" | "yarn" | "pnpm" | "cargo" => FileCategory::Development,
        "tmp" | "temp" | "cache" | "log" | "bak" | "old" | "dmp" | "crashdump" => {
            FileCategory::Temporary
        }
        _ => FileCategory::Other,
    }
}

impl From<ScanSessionStatus> for ScanStage {
    fn from(status: ScanSessionStatus) -> Self {
        match status {
            ScanSessionStatus::Running => ScanStage::Scanning,
            ScanSessionStatus::Completed => ScanStage::Completed,
            ScanSessionStatus::Cancelled => ScanStage::Cancelled,
            ScanSessionStatus::Failed => ScanStage::Failed,
        }
    }
}
