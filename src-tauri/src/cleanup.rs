use crate::models::*;
use crate::safety::SafetyEngine;
use crate::storage::Database;
use anyhow::Result;
use blake3;
use std::collections::HashMap;
use std::ffi::OsStr;
use std::fs::File;
use std::fs::Metadata;
use std::io::{BufReader, Read};
#[cfg(target_os = "windows")]
use std::os::windows::ffi::OsStrExt;
use std::path::{Path, PathBuf};
use std::time::SystemTime;
use tokio::fs;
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
        item: &mut CleanupItem,
        expected_hash: Option<&str>,
    ) -> Result<()> {
        let path = Path::new(path);

        if !self
            .safety
            .is_cleanup_allowed(path.to_str().unwrap(), *rec_type)
        {
            return Err(anyhow::anyhow!("Cleanup not allowed for protected path"));
        }

        let validated_path = self.safety.validate_cleanup_path(path.to_str().unwrap())?;

        if !self.verify_file_identity(path, &validated_path, expected_hash)? {
            return Err(anyhow::anyhow!(
                "File identity verification failed - file may have been replaced"
            ));
        }

        let wide_path: Vec<u16> = OsStr::new(&validated_path.to_string_lossy())
            .encode_wide()
            .chain(Some(0))
            .chain(Some(0))
            .collect();

        let mut file_op = SHFILEOPSTRUCTW {
            hwnd: HWND(0),
            wFunc: FO_DELETE,
            pFrom: PCWSTR(wide_path.as_ptr()),
            pTo: PCWSTR::null(),
            fFlags: FOF_ALLOWUNDO | FOF_NOCONFIRMATION | FOF_NOERRORUI | FOF_SILENT,
            fAnyOperationsAborted: false,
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

        if !self
            .safety
            .is_cleanup_allowed(path.to_str().unwrap(), *rec_type)
        {
            return Err(anyhow::anyhow!("Cleanup not allowed for protected path"));
        }

        let validated_path = self.safety.validate_cleanup_path(path.to_str().unwrap())?;

        if !self.verify_file_identity(path, &validated_path, expected_hash)? {
            return Err(anyhow::anyhow!(
                "File identity verification failed - file may have been replaced"
            ));
        }

        let relative_path = validated_path
            .strip_prefix("\\\\?\\")
            .unwrap_or(&validated_path);
        let quarantine_path = self
            .quarantine_dir
            .join(relative_path.strip_prefix("/").unwrap_or(relative_path));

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

        fs::rename(&validated_path, &final_quarantine_path).await?;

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
        item: &mut CleanupItem,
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

        let original_file_id = Self::get_file_id(&original_meta)?;
        let validated_file_id = Self::get_file_id(&validated_meta)?;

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
            let actual_hash = Self::compute_content_hash(validated_path)?;
            if actual_hash != expected_hash {
                return Ok(false);
            }
        }

        Ok(true)
    }

    #[cfg(target_os = "windows")]
    fn get_file_id(metadata: &Metadata) -> Result<u64> {
        use std::os::windows::fs::MetadataExt;
        Ok(metadata.file_index())
    }

    #[cfg(not(target_os = "windows"))]
    fn get_file_id(_metadata: &Metadata) -> Result<u64> {
        Ok(0)
    }

    pub async fn restore_from_quarantine(&self, quarantine_id: i64) -> Result<()> {
        let record = self
            .db
            .get_quarantine_record_by_id(quarantine_id)
            .await?
            .ok_or_else(|| anyhow::anyhow!("Quarantine record not found"))?;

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

        fs::rename(quarantine_path, original_path).await?;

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
