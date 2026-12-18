use crate::models::*;
use crate::safety::{get_file_index, SafetyEngine};
use crate::storage::Database;
use anyhow::Result;
use blake3;
use std::ffi::OsStr;
use std::fs::File;
use std::io::{BufReader, Read};
#[cfg(target_os = "windows")]
use std::os::windows::ffi::OsStrExt;
use std::path::{Component, Path, PathBuf};
use std::time::SystemTime;
use tokio::fs;
#[cfg(target_os = "windows")]
use windows::core::PCWSTR;
#[cfg(target_os = "windows")]
use windows::Win32::Foundation::*;
#[cfg(target_os = "windows")]
use windows::Win32::UI::Shell::*;

pub struct CleanupEngine {
    pub db: Database,
    pub safety: SafetyEngine,
    pub quarantine_dir: PathBuf,
}

impl CleanupEngine {
    pub fn new(db: Database, quarantine_dir: PathBuf) -> Self {
        Self {
            db,
            safety: SafetyEngine::new(),
            quarantine_dir,
        }
    }

    pub async fn cleanup_files(
        &self,
        scan_session_id: i64,
        file_paths: Vec<(String, RecommendationType)>,
        method: CleanupMethod,
    ) -> Result<CleanupOperation> {
        let mut operation = CleanupOperation {
            id: None,
            scan_session_id,
            started_at: chrono::Utc::now().timestamp(),
            completed_at: None,
            status: CleanupStatus::Running,
            total_selected: file_paths.len() as u32,
            total_size: 0,
            succeeded_count: 0,
            failed_count: 0,
            method,
        };

        let mut items = Vec::new();
        let mut total_size = 0u64;

        for (path, _rec_type) in &file_paths {
            if let Ok(metadata) = std::fs::metadata(path) {
                total_size += metadata.len();
            }
        }

        operation.total_size = total_size;
        let operation_id = self.db.create_cleanup_operation(&operation).await?;
        operation.id = Some(operation_id);

        // Fetch expected content hashes from recommendations for TOCTOU protection
        let expected_hashes = self
            .fetch_expected_hashes(scan_session_id, &file_paths)
            .await?;

        let excluded_paths = self
            .db
            .get_user_settings()
            .await
            .map(|s| s.excluded_paths)
            .unwrap_or_default();

        let mut succeeded_paths = Vec::new();
        for (path, rec_type) in &file_paths {
            let mut item = CleanupItem {
                id: None,
                operation_id,
                path: path.clone(),
                name: Path::new(path)
                    .file_name()
                    .and_then(|n| n.to_str())
                    .unwrap_or("")
                    .to_string(),
                size: std::fs::metadata(path).map(|m| m.len()).unwrap_or(0),
                status: CleanupItemStatus::Pending,
                error: None,
                original_path: None,
            };

            if self.safety.is_path_excluded(path, &excluded_paths) {
                item.status = CleanupItemStatus::Failed;
                item.error = Some("Path is in user excluded paths".to_string());
                operation.failed_count += 1;
                items.push(item);
                continue;
            }

            let expected_hash = expected_hashes.get(path).cloned().flatten();

            let result = match method {
                CleanupMethod::RecycleBin => {
                    self.move_to_recycle_bin(path, rec_type, &mut item, expected_hash.as_deref())
                        .await
                }
                CleanupMethod::Quarantine => {
                    self.move_to_quarantine(path, rec_type, &mut item, expected_hash.as_deref())
                        .await
                }
                CleanupMethod::Permanent => {
                    self.delete_permanently(path, rec_type, &mut item, expected_hash.as_deref())
                        .await
                }
            };

            match result {
                Ok(_) => {
                    item.status = CleanupItemStatus::Success;
                    operation.succeeded_count += 1;
                    succeeded_paths.push(path.clone());
                }
                Err(e) => {
                    item.status = CleanupItemStatus::Failed;
                    item.error = Some(e.to_string());
                    operation.failed_count += 1;
                }
            }

            items.push(item);
        }

        self.db.insert_cleanup_items(&items).await?;
        if !succeeded_paths.is_empty() {
            let _ = self
                .db
                .delete_recommendations_for_paths(scan_session_id, &succeeded_paths)
                .await;
        }

        operation.status = if operation.failed_count == 0 {
            CleanupStatus::Completed
        } else if operation.succeeded_count == 0 {
            CleanupStatus::Failed
        } else {
            CleanupStatus::Partial
        };

        operation.completed_at = Some(chrono::Utc::now().timestamp());
        self.db.update_cleanup_operation(&operation).await?;

        Ok(operation)
    }

    #[cfg(target_os = "windows")]
    async fn move_to_recycle_bin(
        &self,
        path: &str,
        rec_type: &RecommendationType,
        _item: &mut CleanupItem,
        expected_hash: Option<&str>,
    ) -> Result<()> {
        let path = Path::new(path);

        if !self.safety.is_explicit_user_cleanup_allowed(
            path.to_str().unwrap(),
            *rec_type,
            CleanupMethod::RecycleBin,
        ) {
            return Err(anyhow::anyhow!("Cleanup not allowed for protected path"));
        }

        let validated_path = self.safety.validate_cleanup_path(path.to_str().unwrap())?;

        if !self.verify_file_identity(path, &validated_path, expected_hash)? {
            return Err(anyhow::anyhow!(
                "File identity verification failed - file may have been replaced"
            ));
        }

        let validated_str = validated_path.to_string_lossy();
        let clean_str = validated_str
            .strip_prefix("\\\\?\\")
            .unwrap_or(&validated_str);
        let wide_path: Vec<u16> = OsStr::new(clean_str)
            .encode_wide()
            .chain(Some(0))
            .chain(Some(0))
            .collect();

        let mut file_op = SHFILEOPSTRUCTW {
            hwnd: HWND(std::ptr::null_mut()),
            wFunc: FO_DELETE,
            pFrom: PCWSTR(wide_path.as_ptr()),
            pTo: PCWSTR::null(),
            fFlags: (FOF_ALLOWUNDO | FOF_NOCONFIRMATION | FOF_NOERRORUI | FOF_SILENT).0 as u16,
            fAnyOperationsAborted: false.into(),
            hNameMappings: std::ptr::null_mut(),
            lpszProgressTitle: PCWSTR::null(),
        };

        let result = unsafe { SHFileOperationW(&mut file_op) };

        if result != 0 {
            return Err(anyhow::anyhow!(
                "Failed to move to recycle bin: error code {}",
                result
            ));
        }

        Ok(())
    }

    #[cfg(not(target_os = "windows"))]
    async fn move_to_recycle_bin(
        &self,
        _path: &str,
        _rec_type: &RecommendationType,
        _item: &mut CleanupItem,
        _expected_hash: Option<&str>,
    ) -> Result<()> {
        Err(anyhow::anyhow!(
            "Recycle Bin is not supported on this platform"
        ))
    }

    async fn move_to_quarantine(
        &self,
        path: &str,
        rec_type: &RecommendationType,
        item: &mut CleanupItem,
        expected_hash: Option<&str>,
    ) -> Result<()> {
        let path = Path::new(path);

        if !self.safety.is_explicit_user_cleanup_allowed(
            path.to_str().unwrap(),
            *rec_type,
            CleanupMethod::Quarantine,
        ) {
            return Err(anyhow::anyhow!("Cleanup not allowed for protected path"));
        }

        let validated_path = self.safety.validate_cleanup_path(path.to_str().unwrap())?;

        if !self.verify_file_identity(path, &validated_path, expected_hash)? {
            return Err(anyhow::anyhow!(
                "File identity verification failed - file may have been replaced"
            ));
        }

        let relative_subpath = Self::build_quarantine_relative_path(&validated_path);
        let quarantine_path = self.quarantine_dir.join(relative_subpath);

        if let Some(parent) = quarantine_path.parent() {
            fs::create_dir_all(parent).await?;
        }

        let timestamp = SystemTime::now()
            .duration_since(SystemTime::UNIX_EPOCH)
            .unwrap()
            .as_millis();

        let final_quarantine_path = if quarantine_path.exists() {
            let stem = quarantine_path
                .file_stem()
                .and_then(|s| s.to_str())
                .unwrap_or("file");
            let ext = quarantine_path
                .extension()
                .and_then(|s| s.to_str())
                .unwrap_or("");
            if ext.is_empty() {
                quarantine_path.with_file_name(format!("{}_{}", stem, timestamp))
            } else {
                quarantine_path.with_file_name(format!("{}_{}.{}", stem, timestamp, ext))
            }
        } else {
            quarantine_path
        };

        Self::move_with_cross_drive_fallback(&validated_path, &final_quarantine_path).await?;

        item.original_path = Some(validated_path.to_string_lossy().to_string());

        let record = QuarantineRecord {
            id: None,
            original_path: validated_path.to_string_lossy().to_string(),
            quarantine_path: final_quarantine_path.to_string_lossy().to_string(),
            name: item.name.clone(),
            size: item.size,
            deleted_at: chrono::Utc::now().timestamp(),
            cleanup_operation_id: item.operation_id,
            metadata: None,
        };

        self.db.insert_quarantine_records(&[record]).await?;

        Ok(())
    }

    async fn delete_permanently(
        &self,
        path: &str,
        rec_type: &RecommendationType,
        _item: &mut CleanupItem,
        expected_hash: Option<&str>,
    ) -> Result<()> {
        let path = Path::new(path);

        if !self
            .safety
            .is_cleanup_allowed(path.to_str().unwrap(), *rec_type)
        {
            return Err(anyhow::anyhow!(
                "Permanent deletion not allowed for protected path"
            ));
        }

        let validated_path = self.safety.validate_cleanup_path(path.to_str().unwrap())?;

        if !self.verify_file_identity(path, &validated_path, expected_hash)? {
            return Err(anyhow::anyhow!(
                "File identity verification failed - file may have been replaced"
            ));
        }

        if validated_path.is_dir() {
            fs::remove_dir_all(&validated_path).await?;
        } else {
            fs::remove_file(&validated_path).await?;
        }

        Ok(())
    }

    pub fn compute_content_hash(path: &Path) -> Result<String> {
        let file = File::open(path)?;
        let mut reader = BufReader::new(file);
        let mut hasher = blake3::Hasher::new();
        let mut buffer = [0u8; 128 * 1024];

        loop {
            let bytes_read = reader.read(&mut buffer)?;
            if bytes_read == 0 {
                break;
            }
            hasher.update(&buffer[..bytes_read]);
        }

        let hash = hasher.finalize();
        Ok(hash.to_hex().to_string())
    }

    pub fn verify_file_identity(
        &self,
        original_path: &Path,
        validated_path: &Path,
        expected_hash: Option<&str>,
    ) -> Result<bool> {
        use std::fs;

        let original_meta = match fs::metadata(original_path) {
            Ok(m) => m,
            Err(_) => return Ok(false),
        };

        let validated_meta = match fs::metadata(validated_path) {
            Ok(m) => m,
            Err(_) => return Ok(false),
        };

        let original_file_id = get_file_index(original_path);
        let validated_file_id = get_file_index(validated_path);

        if original_file_id != validated_file_id {
            return Ok(false);
        }

        let original_modified = original_meta.modified().ok();
        let validated_modified = validated_meta.modified().ok();

        if original_modified != validated_modified {
            return Ok(false);
        }

        // Verify content hash if provided
        if let Some(expected_hash) = expected_hash {
            if !expected_hash.is_empty() {
                let actual_hash = Self::compute_content_hash(validated_path)?;
                if actual_hash != expected_hash {
                    return Ok(false);
                }
            }
        }

        Ok(true)
    }

    /// Build a strictly relative path from `validated_path` so joining onto `quarantine_dir`
    /// never overwrites `quarantine_dir` (e.g. `C:\Users\a.txt` -> `C\Users\a.txt`).
    pub fn build_quarantine_relative_path(validated_path: &Path) -> PathBuf {
        let mut rel = PathBuf::new();
        for comp in validated_path.components() {
            match comp {
                Component::Prefix(prefix) => {
                    let s = prefix.as_os_str().to_string_lossy();
                    let cleaned = s
                        .strip_prefix("\\\\?\\")
                        .unwrap_or(&s)
                        .trim_end_matches(':')
                        .replace(['\\', '/'], "_");
                    if !cleaned.is_empty() {
                        rel.push(cleaned);
                    }
                }
                Component::RootDir => {}
                Component::Normal(part) => rel.push(part),
                Component::ParentDir | Component::CurDir => {}
            }
        }
        rel
    }

    async fn move_with_cross_drive_fallback(src: &Path, dst: &Path) -> Result<()> {
        if fs::rename(src, dst).await.is_ok() {
            return Ok(());
        }

        if src.is_dir() {
            fs::create_dir_all(dst).await?;
            fs::remove_dir(src).await?;
            return Ok(());
        }

        let src_len = fs::metadata(src).await?.len();
        fs::copy(src, dst).await?;
        let dst_len = fs::metadata(dst).await?.len();
        if src_len != dst_len {
            let _ = fs::remove_file(dst).await;
            return Err(anyhow::anyhow!(
                "Cross-drive copy size mismatch ({} != {})",
                src_len,
                dst_len
            ));
        }
        fs::remove_file(src).await?;
        Ok(())
    }

    pub async fn restore_from_quarantine(&self, quarantine_id: i64) -> Result<()> {
        let record = self
            .db
            .get_quarantine_record_by_id(quarantine_id)
            .await?
            .ok_or_else(|| anyhow::anyhow!("Quarantine record not found"))?;

        if self.safety.is_protected(&record.original_path) {
            return Err(anyhow::anyhow!(
                "Cannot restore to protected path: {}",
                record.original_path
            ));
        }

        let quarantine_path = Path::new(&record.quarantine_path);
        let original_path = Path::new(&record.original_path);

        if !quarantine_path.exists() {
            return Err(anyhow::anyhow!("Quarantine file no longer exists"));
        }

        if original_path.exists() {
            return Err(anyhow::anyhow!(
                "Original path already exists: {}",
                original_path.display()
            ));
        }

        if let Some(parent) = original_path.parent() {
            fs::create_dir_all(parent).await?;
        }

        Self::move_with_cross_drive_fallback(quarantine_path, original_path).await?;
        self.db.delete_quarantine_record(quarantine_id).await?;

        Ok(())
    }

    pub async fn get_quarantine_size(&self) -> Result<u64> {
        let records = self.db.get_quarantine_records(10000).await?;
        Ok(records.iter().map(|r| r.size).sum())
    }

    pub async fn clear_quarantine(&self, older_than_days: Option<i64>) -> Result<u32> {
        let records = self.db.get_quarantine_records(10000).await?;
        let mut cleared = 0u32;

        let cutoff = older_than_days.map(|days| chrono::Utc::now().timestamp() - (days * 86400));

        for record in records {
            let should_clear = cutoff.map_or(true, |c| record.deleted_at < c);

            if should_clear {
                let quarantine_path = Path::new(&record.quarantine_path);
                if quarantine_path.exists() {
                    if let Err(e) = fs::remove_file(quarantine_path).await {
                        tracing::warn!("Failed to remove quarantine file: {}", e);
                        continue;
                    }
                }
                if let Some(id) = record.id {
                    self.db.delete_quarantine_record(id).await?;
                }
                cleared += 1;
            }
        }

        Ok(cleared)
    }

    async fn fetch_expected_hashes(
        &self,
        scan_session_id: i64,
        file_paths: &[(String, RecommendationType)],
    ) -> Result<std::collections::HashMap<String, Option<String>>> {
        self.db
            .fetch_expected_hashes(scan_session_id, file_paths)
            .await
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use sqlx::SqlitePool;

    async fn test_db() -> (Database, tempfile::TempDir) {
        let dir = tempfile::tempdir().unwrap();
        let db_path = dir.path().join("test.db");
        let pool = SqlitePool::connect(&format!("sqlite://{}?mode=rwc", db_path.display()))
            .await
            .unwrap();
        sqlx::migrate!("./migrations").run(&pool).await.unwrap();
        (Database::new(pool), dir)
    }

    #[test]
    fn test_build_quarantine_relative_path_stays_relative() {
        let p1 = Path::new("C:\\Users\\Test\\file.txt");
        let rel1 = CleanupEngine::build_quarantine_relative_path(p1);
        assert!(rel1.is_relative());
        assert_eq!(rel1, PathBuf::from("C\\Users\\Test\\file.txt"));

        let p2 = Path::new("\\\\?\\D:\\Temp\\a.tmp");
        let rel2 = CleanupEngine::build_quarantine_relative_path(p2);
        assert!(rel2.is_relative());
        assert_eq!(rel2, PathBuf::from("D\\Temp\\a.tmp"));

        let q_dir = Path::new("C:\\Quarantine");
        assert!(q_dir.join(rel2).starts_with(q_dir));
    }

    #[tokio::test]
    async fn test_quarantine_and_restore_lifecycle() {
        let (db, dir) = test_db().await;
        let quarantine_dir = dir.path().join("quarantine");
        let engine = CleanupEngine::new(db.clone(), quarantine_dir.clone());

        let session_id = db
            .create_scan_session(&ScanSession {
                id: None,
                drive_letters: vec!["C".to_string()],
                started_at: 0,
                completed_at: None,
                status: ScanSessionStatus::Completed,
                total_files: 1,
                total_directories: 0,
                total_size: 11,
                error_count: 0,
                scan_type: ScanType::Full,
            })
            .await
            .unwrap();

        let src_file = dir.path().join("temp_test.tmp");
        std::fs::write(&src_file, b"hello world").unwrap();
        let src_str = src_file.to_string_lossy().to_string();

        let op = engine
            .cleanup_files(
                session_id,
                vec![(src_str.clone(), RecommendationType::TemporaryFiles)],
                CleanupMethod::Quarantine,
            )
            .await
            .unwrap();

        assert_eq!(op.succeeded_count, 1);
        assert_eq!(op.failed_count, 0);
        assert!(!src_file.exists());

        let records = db.get_quarantine_records(10).await.unwrap();
        assert_eq!(records.len(), 1);
        assert!(Path::new(&records[0].quarantine_path).starts_with(&quarantine_dir));
        assert!(Path::new(&records[0].quarantine_path).exists());

        let rec_id = records[0].id.unwrap();
        engine.restore_from_quarantine(rec_id).await.unwrap();

        assert!(src_file.exists());
        assert_eq!(engine.get_quarantine_size().await.unwrap(), 0);
    }

    #[tokio::test]
    async fn test_toctou_identity_rejects_modified_file() {
        let (db, dir) = test_db().await;
        let engine = CleanupEngine::new(db, dir.path().join("q"));
        let file = dir.path().join("toctou.tmp");
        std::fs::write(&file, b"original").unwrap();
        let original_hash = CleanupEngine::compute_content_hash(&file).unwrap();

        std::fs::write(&file, b"tampered").unwrap();
        let ok = engine
            .verify_file_identity(&file, &file, Some(&original_hash))
            .unwrap();
        assert!(!ok);
    }

    #[tokio::test]
    async fn test_explicit_duplicate_quarantine_allowed_but_permanent_blocked() {
        let (db, dir) = test_db().await;
        let quarantine_dir = dir.path().join("quarantine");
        let engine = CleanupEngine::new(db.clone(), quarantine_dir);

        let session_id = db
            .create_scan_session(&ScanSession {
                id: None,
                drive_letters: vec!["C".to_string()],
                started_at: 0,
                completed_at: Some(1),
                status: ScanSessionStatus::Completed,
                total_files: 1,
                total_directories: 0,
                total_size: 9,
                error_count: 0,
                scan_type: ScanType::Full,
            })
            .await
            .unwrap();

        let dup_file = dir.path().join("dup_copy.txt");
        std::fs::write(&dup_file, b"duplicate").unwrap();

        // Permanent deletion of DuplicateFiles must still be rejected.
        let perm_op = engine
            .cleanup_files(
                session_id,
                vec![(
                    dup_file.to_string_lossy().to_string(),
                    RecommendationType::DuplicateFiles,
                )],
                CleanupMethod::Permanent,
            )
            .await
            .unwrap();
        assert_eq!(perm_op.failed_count, 1);
        assert!(dup_file.exists());

        // Explicit user-confirmed Quarantine of DuplicateFiles must succeed.
        let q_op = engine
            .cleanup_files(
                session_id,
                vec![(
                    dup_file.to_string_lossy().to_string(),
                    RecommendationType::DuplicateFiles,
                )],
                CleanupMethod::Quarantine,
            )
            .await
            .unwrap();
        assert_eq!(q_op.succeeded_count, 1);
        assert_eq!(q_op.failed_count, 0);
        assert!(!dup_file.exists());
    }
}
