use crate::models::*;
use anyhow::Result;
use directories::ProjectDirs;
use sqlx::{Row, SqlitePool};
use std::path::PathBuf;

pub async fn initialize_database() -> Result<SqlitePool> {
    let db_path = get_database_path()?;
    initialize_database_at(&db_path).await
}

pub async fn initialize_database_at(db_path: &std::path::Path) -> Result<SqlitePool> {
    if let Some(parent) = db_path.parent() {
        std::fs::create_dir_all(parent)?;
    }

    let pool = SqlitePool::connect(&format!("sqlite://{}?mode=rwc", db_path.display())).await?;

    // Enable WAL journal mode for crash consistency (sqlx does not accept it as a URL param).
    let _ = sqlx::query("PRAGMA journal_mode=WAL").execute(&pool).await;

    run_migrations(&pool).await?;

    Ok(pool)
}

fn get_database_path() -> Result<PathBuf> {
    let proj_dirs = ProjectDirs::from("com", "spacepilot", "SpacePilot")
        .ok_or_else(|| anyhow::anyhow!("Could not determine config directory"))?;

    Ok(proj_dirs.data_dir().join("spacepilot.db"))
}

async fn run_migrations(pool: &SqlitePool) -> Result<()> {
    sqlx::migrate!("./migrations").run(pool).await?;
    Ok(())
}

fn parse_scan_type(raw: Option<&str>) -> ScanType {
    let trimmed = raw.unwrap_or("full").trim().trim_matches('"');
    if trimmed.eq_ignore_ascii_case("quick") {
        ScanType::Quick
    } else if trimmed.eq_ignore_ascii_case("incremental") {
        ScanType::Incremental
    } else {
        ScanType::Full
    }
}

#[derive(Clone)]
pub struct Database {
    pool: SqlitePool,
}

impl Database {
    pub fn new(pool: SqlitePool) -> Self {
        Self { pool }
    }

    pub fn pool(&self) -> &SqlitePool {
        &self.pool
    }

    pub async fn create_scan_session(&self, session: &ScanSession) -> Result<i64> {
        let result = sqlx::query(
            r#"
            INSERT INTO scan_sessions (drive_letters, started_at, status, total_files, total_directories, total_size, error_count, scan_type)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            "#
        )
        .bind(serde_json::to_string(&session.drive_letters)?)
        .bind(session.started_at)
        .bind(serde_json::to_string(&session.status)?)
        .bind(session.total_files as i64)
        .bind(session.total_directories as i64)
        .bind(session.total_size as i64)
        .bind(session.error_count as i64)
        .bind(serde_json::to_string(&session.scan_type)?)
        .execute(&self.pool)
        .await?;

        Ok(result.last_insert_rowid())
    }

    pub async fn update_scan_session(&self, session: &ScanSession) -> Result<()> {
        sqlx::query(
            r#"
            UPDATE scan_sessions 
            SET completed_at = ?, status = ?, total_files = ?, total_directories = ?, total_size = ?, error_count = ?, scan_type = ?
            WHERE id = ?
            "#
        )
        .bind(session.completed_at)
        .bind(serde_json::to_string(&session.status)?)
        .bind(session.total_files as i64)
        .bind(session.total_directories as i64)
        .bind(session.total_size as i64)
        .bind(session.error_count as i64)
        .bind(serde_json::to_string(&session.scan_type)?)
        .bind(session.id.unwrap())
        .execute(&self.pool)
        .await?;

        Ok(())
    }

    pub async fn get_scan_sessions(&self, limit: i64) -> Result<Vec<ScanSession>> {
        let rows = sqlx::query(
            r#"
            SELECT id, drive_letters, started_at, completed_at, status, total_files, total_directories, total_size, error_count, scan_type
            FROM scan_sessions
            ORDER BY started_at DESC
            LIMIT ?
            "#
        )
        .bind(limit)
        .fetch_all(&self.pool)
        .await?;

        let mut sessions = Vec::new();
        for row in rows {
            sessions.push(ScanSession {
                id: Some(row.get("id")),
                drive_letters: serde_json::from_str(row.get("drive_letters"))?,
                started_at: row.get("started_at"),
                completed_at: row.get("completed_at"),
                status: serde_json::from_str(row.get("status"))?,
                total_files: row.get::<i64, _>("total_files") as u64,
                total_directories: row.get::<i64, _>("total_directories") as u64,
                total_size: row.get::<i64, _>("total_size") as u64,
                error_count: row.get::<i64, _>("error_count") as u64,
                scan_type: parse_scan_type(row.get::<Option<String>, _>("scan_type").as_deref()),
            });
        }

        Ok(sessions)
    }

    pub async fn insert_file_records(&self, files: &[FileRecord]) -> Result<()> {
        let mut tx = self.pool.begin().await?;

        for file in files {
            sqlx::query(
                r#"
                INSERT INTO file_records (path, name, size, extension, category, created_at, modified_at, accessed_at, is_directory, parent_path, drive_letter, scan_session_id, content_hash, file_index)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                "#
            )
            .bind(&file.path)
            .bind(&file.name)
            .bind(file.size as i64)
            .bind(&file.extension)
            .bind(serde_json::to_string(&file.category)?)
            .bind(file.created_at)
            .bind(file.modified_at)
            .bind(file.accessed_at)
            .bind(file.is_directory)
            .bind(&file.parent_path)
            .bind(&file.drive_letter)
            .bind(file.scan_session_id)
            .bind(&file.content_hash)
            .bind(file.file_index as i64)
            .execute(&mut *tx)
            .await?;
        }

        tx.commit().await?;
        Ok(())
    }

    /// Get all file records for a given scan session (used for incremental comparison).
    pub async fn get_file_records_for_session(
        &self,
        scan_session_id: i64,
    ) -> Result<Vec<FileRecord>> {
        let rows = sqlx::query(
            r#"
            SELECT id, path, name, size, extension, category, created_at, modified_at, accessed_at, is_directory, parent_path, drive_letter, scan_session_id, content_hash, file_index
            FROM file_records
            WHERE scan_session_id = ?
            "#
        )
        .bind(scan_session_id)
        .fetch_all(&self.pool)
        .await?;

        let mut records = Vec::new();
        for row in rows {
            records.push(FileRecord {
                id: Some(row.get("id")),
                path: row.get("path"),
                name: row.get("name"),
                size: row.get::<i64, _>("size") as u64,
                extension: row.get("extension"),
                category: serde_json::from_str(row.get("category"))?,
                created_at: row.get("created_at"),
                modified_at: row.get("modified_at"),
                accessed_at: row.get("accessed_at"),
                is_directory: row.get("is_directory"),
                parent_path: row.get("parent_path"),
                drive_letter: row.get("drive_letter"),
                scan_session_id: row.get("scan_session_id"),
                content_hash: row.get::<Option<String>, _>("content_hash"),
                file_index: row.get::<Option<i64>, _>("file_index").unwrap_or(0) as u64,
            });
        }

        Ok(records)
    }

    /// Get the most recent completed scan session for the given drive letters.
    pub async fn get_latest_completed_session(
        &self,
        drive_letters: &[String],
    ) -> Result<Option<ScanSession>> {
        let drives_json = serde_json::to_string(drive_letters)?;
        let row = sqlx::query(
            r#"
            SELECT id, drive_letters, started_at, completed_at, status, total_files, total_directories, total_size, error_count, scan_type
            FROM scan_sessions
            WHERE drive_letters = ? AND status IN ('completed', '"completed"')
            ORDER BY started_at DESC
            LIMIT 1
            "#
        )
        .bind(drives_json)
        .fetch_optional(&self.pool)
        .await?;

        match row {
            Some(r) => Ok(Some(ScanSession {
                id: Some(r.get("id")),
                drive_letters: serde_json::from_str(r.get("drive_letters"))?,
                started_at: r.get("started_at"),
                completed_at: r.get("completed_at"),
                status: serde_json::from_str(r.get("status"))?,
                total_files: r.get::<i64, _>("total_files") as u64,
                total_directories: r.get::<i64, _>("total_directories") as u64,
                total_size: r.get::<i64, _>("total_size") as u64,
                error_count: r.get::<i64, _>("error_count") as u64,
                scan_type: parse_scan_type(r.get::<Option<String>, _>("scan_type").as_deref()),
            })),
            None => Ok(None),
        }
    }

    /// Delete file records for paths not in the keep list (stale records from deleted files).
    pub async fn delete_stale_file_records(
        &self,
        scan_session_id: i64,
        paths_to_keep: &[String],
    ) -> Result<u64> {
        if paths_to_keep.is_empty() {
            let result = sqlx::query("DELETE FROM file_records WHERE scan_session_id = ?")
                .bind(scan_session_id)
                .execute(&self.pool)
                .await?;
            return Ok(result.rows_affected());
        }

        // Chunk via a temp table to avoid SQLite's SQLITE_MAX_VARIABLE_NUMBER limit.
        let mut tx = self.pool.begin().await?;
        sqlx::query("CREATE TEMP TABLE IF NOT EXISTS _keep_paths (path TEXT PRIMARY KEY)")
            .execute(&mut *tx)
            .await?;
        sqlx::query("DELETE FROM _keep_paths")
            .execute(&mut *tx)
            .await?;

        for chunk in paths_to_keep.chunks(500) {
            let placeholders = chunk.iter().map(|_| "(?)").collect::<Vec<_>>().join(",");
            let insert_sql = format!(
                "INSERT OR IGNORE INTO _keep_paths (path) VALUES {}",
                placeholders
            );
            let mut q = sqlx::query(&insert_sql);
            for path in chunk {
                q = q.bind(path);
            }
            q.execute(&mut *tx).await?;
        }

        let result = sqlx::query(
            "DELETE FROM file_records WHERE scan_session_id = ? AND path NOT IN (SELECT path FROM _keep_paths)",
        )
        .bind(scan_session_id)
        .execute(&mut *tx)
        .await?;

        sqlx::query("DELETE FROM _keep_paths")
            .execute(&mut *tx)
            .await?;
        tx.commit().await?;
        Ok(result.rows_affected())
    }

    /// Get file records by path (used for rename detection).
    pub async fn get_file_record_by_path(&self, path: &str) -> Result<Option<FileRecord>> {
        let row = sqlx::query(
            r#"
            SELECT id, path, name, size, extension, category, created_at, modified_at, accessed_at, is_directory, parent_path, drive_letter, scan_session_id, content_hash, file_index
            FROM file_records
            WHERE path = ?
            ORDER BY scan_session_id DESC
            LIMIT 1
            "#
        )
        .bind(path)
        .fetch_optional(&self.pool)
        .await?;

        match row {
            Some(r) => Ok(Some(FileRecord {
                id: Some(r.get("id")),
                path: r.get("path"),
                name: r.get("name"),
                size: r.get::<i64, _>("size") as u64,
                extension: r.get("extension"),
                category: serde_json::from_str(r.get("category"))?,
                created_at: r.get("created_at"),
                modified_at: r.get("modified_at"),
                accessed_at: r.get("accessed_at"),
                is_directory: r.get("is_directory"),
                parent_path: r.get("parent_path"),
                drive_letter: r.get("drive_letter"),
                scan_session_id: r.get("scan_session_id"),
                content_hash: r.get::<Option<String>, _>("content_hash"),
                file_index: r.get::<Option<i64>, _>("file_index").unwrap_or(0) as u64,
            })),
            None => Ok(None),
        }
    }

    pub async fn insert_folder_records(&self, folders: &[FolderRecord]) -> Result<()> {
        let mut tx = self.pool.begin().await?;

        for folder in folders {
            sqlx::query(
                r#"
                INSERT INTO folder_records (path, name, size, file_count, directory_count, modified_at, parent_path, drive_letter, scan_session_id)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                "#
            )
            .bind(&folder.path)
            .bind(&folder.name)
            .bind(folder.size as i64)
            .bind(folder.file_count as i64)
            .bind(folder.directory_count as i64)
            .bind(folder.modified_at)
            .bind(&folder.parent_path)
            .bind(&folder.drive_letter)
            .bind(folder.scan_session_id)
            .execute(&mut *tx)
            .await?;
        }

        tx.commit().await?;
        Ok(())
    }

    pub async fn get_category_stats(&self, scan_session_id: i64) -> Result<Vec<CategoryStats>> {
        let rows = sqlx::query(
            r#"
            SELECT category, COUNT(*) as count, SUM(size) as total_size
            FROM file_records
            WHERE scan_session_id = ? AND is_directory = 0
            GROUP BY category
            ORDER BY total_size DESC
            "#,
        )
        .bind(scan_session_id)
        .fetch_all(&self.pool)
        .await?;

        let total_size: u64 = rows
            .iter()
            .map(|r| r.get::<i64, _>("total_size") as u64)
            .sum();

        let mut stats = Vec::new();
        for row in rows {
            let category: FileCategory = serde_json::from_str(row.get("category"))?;
            let count = row.get::<i64, _>("count") as u64;
            let size = row.get::<i64, _>("total_size") as u64;
            let percentage = if total_size > 0 {
                (size as f64 / total_size as f64) * 100.0
            } else {
                0.0
            };

            stats.push(CategoryStats {
                category,
                count,
                total_size: size,
                percentage,
            });
        }

        Ok(stats)
    }

    pub async fn get_large_files(
        &self,
        scan_session_id: i64,
        threshold: u64,
        limit: i64,
    ) -> Result<Vec<LargeFile>> {
        let rows = sqlx::query(
            r#"
            SELECT path, name, size, extension, category, modified_at, parent_path
            FROM file_records
            WHERE scan_session_id = ? AND is_directory = 0 AND size >= ?
            ORDER BY size DESC
            LIMIT ?
            "#,
        )
        .bind(scan_session_id)
        .bind(threshold as i64)
        .bind(limit)
        .fetch_all(&self.pool)
        .await?;

        let mut files = Vec::new();
        for row in rows {
            files.push(LargeFile {
                path: row.get("path"),
                name: row.get("name"),
                size: row.get::<i64, _>("size") as u64,
                extension: row.get("extension"),
                category: serde_json::from_str(row.get("category"))?,
                modified_at: row.get("modified_at"),
                parent_path: row.get("parent_path"),
            });
        }

        Ok(files)
    }

    pub async fn replace_recommendations(
        &self,
        scan_session_id: i64,
        recommendations: &[Recommendation],
    ) -> Result<()> {
        let mut tx = self.pool.begin().await?;
        sqlx::query("DELETE FROM recommendations WHERE scan_session_id = ?")
            .bind(scan_session_id)
            .execute(&mut *tx)
            .await?;

        for rec in recommendations {
            sqlx::query(
                r#"
                INSERT INTO recommendations (rec_type, path, name, size, category, risk_level, reason, description, estimated_reclaimable, is_eligible, scan_session_id, metadata)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                "#
            )
            .bind(serde_json::to_string(&rec.rec_type)?)
            .bind(&rec.path)
            .bind(&rec.name)
            .bind(rec.size as i64)
            .bind(serde_json::to_string(&rec.category)?)
            .bind(serde_json::to_string(&rec.risk_level)?)
            .bind(&rec.reason)
            .bind(&rec.description)
            .bind(rec.estimated_reclaimable as i64)
            .bind(rec.is_eligible)
            .bind(rec.scan_session_id)
            .bind(rec.metadata.as_ref().map(serde_json::to_string).transpose()?)
            .execute(&mut *tx)
            .await?;
        }

        tx.commit().await?;
        Ok(())
    }

    pub async fn delete_recommendations_for_paths(
        &self,
        scan_session_id: i64,
        paths: &[String],
    ) -> Result<()> {
        for chunk in paths.chunks(500) {
            let placeholders = chunk.iter().map(|_| "?").collect::<Vec<_>>().join(",");
            let query = format!(
                "DELETE FROM recommendations WHERE scan_session_id = ? AND path IN ({})",
                placeholders
            );
            let mut q = sqlx::query(&query).bind(scan_session_id);
            for path in chunk {
                q = q.bind(path);
            }
            q.execute(&self.pool).await?;
        }
        Ok(())
    }

    pub async fn insert_recommendations(&self, recommendations: &[Recommendation]) -> Result<()> {
        let mut tx = self.pool.begin().await?;

        for rec in recommendations {
            sqlx::query(
                r#"
                INSERT INTO recommendations (rec_type, path, name, size, category, risk_level, reason, description, estimated_reclaimable, is_eligible, scan_session_id, metadata)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                "#
            )
            .bind(serde_json::to_string(&rec.rec_type)?)
            .bind(&rec.path)
            .bind(&rec.name)
            .bind(rec.size as i64)
            .bind(serde_json::to_string(&rec.category)?)
            .bind(serde_json::to_string(&rec.risk_level)?)
            .bind(&rec.reason)
            .bind(&rec.description)
            .bind(rec.estimated_reclaimable as i64)
            .bind(rec.is_eligible)
            .bind(rec.scan_session_id)
            .bind(rec.metadata.as_ref().map(serde_json::to_string).transpose()?)
            .execute(&mut *tx)
            .await?;
        }

        tx.commit().await?;
        Ok(())
    }

    pub async fn get_recommendations(&self, scan_session_id: i64) -> Result<Vec<Recommendation>> {
        let rows = sqlx::query(
            r#"
            SELECT id, rec_type, path, name, size, category, risk_level, reason, description, estimated_reclaimable, is_eligible, scan_session_id, metadata
            FROM recommendations
            WHERE scan_session_id = ?
            ORDER BY 
                CASE REPLACE(risk_level, '"', '') WHEN 'green' THEN 0 WHEN 'yellow' THEN 1 WHEN 'red' THEN 2 ELSE 3 END,
                estimated_reclaimable DESC
            "#
        )
        .bind(scan_session_id)
        .fetch_all(&self.pool)
        .await?;

        let mut recs = Vec::new();
        for row in rows {
            recs.push(Recommendation {
                id: Some(row.get("id")),
                rec_type: serde_json::from_str(row.get("rec_type"))?,
                path: row.get("path"),
                name: row.get("name"),
                size: row.get::<i64, _>("size") as u64,
                category: serde_json::from_str(row.get("category"))?,
                risk_level: serde_json::from_str(row.get("risk_level"))?,
                reason: row.get("reason"),
                description: row.get("description"),
                estimated_reclaimable: row.get::<i64, _>("estimated_reclaimable") as u64,
                is_eligible: row.get("is_eligible"),
                scan_session_id: row.get("scan_session_id"),
                metadata: row
                    .get::<Option<String>, _>("metadata")
                    .and_then(|s| serde_json::from_str(&s).ok()),
            });
        }

        Ok(recs)
    }

    pub async fn create_cleanup_operation(&self, operation: &CleanupOperation) -> Result<i64> {
        let result = sqlx::query(
            r#"
            INSERT INTO cleanup_operations (scan_session_id, started_at, status, total_selected, total_size, succeeded_count, failed_count, method)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            "#
        )
        .bind(operation.scan_session_id)
        .bind(operation.started_at)
        .bind(serde_json::to_string(&operation.status)?)
        .bind(operation.total_selected as i64)
        .bind(operation.total_size as i64)
        .bind(operation.succeeded_count as i64)
        .bind(operation.failed_count as i64)
        .bind(serde_json::to_string(&operation.method)?)
        .execute(&self.pool)
        .await?;

        Ok(result.last_insert_rowid())
    }

    pub async fn update_cleanup_operation(&self, operation: &CleanupOperation) -> Result<()> {
        sqlx::query(
            r#"
            UPDATE cleanup_operations
            SET completed_at = ?, status = ?, succeeded_count = ?, failed_count = ?
            WHERE id = ?
            "#,
        )
        .bind(operation.completed_at)
        .bind(serde_json::to_string(&operation.status)?)
        .bind(operation.succeeded_count as i64)
        .bind(operation.failed_count as i64)
        .bind(operation.id.unwrap())
        .execute(&self.pool)
        .await?;

        Ok(())
    }

    pub async fn insert_cleanup_items(&self, items: &[CleanupItem]) -> Result<()> {
        let mut tx = self.pool.begin().await?;

        for item in items {
            sqlx::query(
                r#"
                INSERT INTO cleanup_items (operation_id, path, name, size, status, error, original_path)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                "#
            )
            .bind(item.operation_id)
            .bind(&item.path)
            .bind(&item.name)
            .bind(item.size as i64)
            .bind(serde_json::to_string(&item.status)?)
            .bind(&item.error)
            .bind(&item.original_path)
            .execute(&mut *tx)
            .await?;
        }

        tx.commit().await?;
        Ok(())
    }

    pub async fn get_cleanup_history(&self, limit: i64) -> Result<Vec<CleanupOperation>> {
        let rows = sqlx::query(
            r#"
            SELECT id, scan_session_id, started_at, completed_at, status, total_selected, total_size, succeeded_count, failed_count, method
            FROM cleanup_operations
            ORDER BY started_at DESC
            LIMIT ?
            "#
        )
        .bind(limit)
        .fetch_all(&self.pool)
        .await?;

        let mut ops = Vec::new();
        for row in rows {
            ops.push(CleanupOperation {
                id: Some(row.get("id")),
                scan_session_id: row.get("scan_session_id"),
                started_at: row.get("started_at"),
                completed_at: row.get("completed_at"),
                status: serde_json::from_str(row.get("status"))?,
                total_selected: row.get::<i64, _>("total_selected") as u32,
                total_size: row.get::<i64, _>("total_size") as u64,
                succeeded_count: row.get::<i64, _>("succeeded_count") as u32,
                failed_count: row.get::<i64, _>("failed_count") as u32,
                method: serde_json::from_str(row.get("method"))?,
            });
        }

        Ok(ops)
    }

    pub async fn get_cleanup_items(&self, operation_id: i64) -> Result<Vec<CleanupItem>> {
        let rows = sqlx::query(
            r#"
            SELECT id, operation_id, path, name, size, status, error, original_path
            FROM cleanup_items
            WHERE operation_id = ?
            ORDER BY id
            "#,
        )
        .bind(operation_id)
        .fetch_all(&self.pool)
        .await?;

        let mut items = Vec::new();
        for row in rows {
            items.push(CleanupItem {
                id: Some(row.get("id")),
                operation_id: row.get("operation_id"),
                path: row.get("path"),
                name: row.get("name"),
                size: row.get::<i64, _>("size") as u64,
                status: serde_json::from_str(row.get("status"))?,
                error: row.get::<Option<String>, _>("error"),
                original_path: row.get::<Option<String>, _>("original_path"),
            });
        }

        Ok(items)
    }

    pub async fn insert_quarantine_records(&self, records: &[QuarantineRecord]) -> Result<()> {
        let mut tx = self.pool.begin().await?;

        for record in records {
            sqlx::query(
                r#"
                INSERT INTO quarantine_records (original_path, quarantine_path, name, size, deleted_at, cleanup_operation_id, metadata)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                "#
            )
            .bind(&record.original_path)
            .bind(&record.quarantine_path)
            .bind(&record.name)
            .bind(record.size as i64)
            .bind(record.deleted_at)
            .bind(record.cleanup_operation_id)
            .bind(record.metadata.as_ref().map(serde_json::to_string).transpose()?)
            .execute(&mut *tx)
            .await?;
        }

        tx.commit().await?;
        Ok(())
    }

    pub async fn get_quarantine_records(&self, limit: i64) -> Result<Vec<QuarantineRecord>> {
        let rows = sqlx::query(
            r#"
            SELECT id, original_path, quarantine_path, name, size, deleted_at, cleanup_operation_id, metadata
            FROM quarantine_records
            ORDER BY deleted_at DESC
            LIMIT ?
            "#
        )
        .bind(limit)
        .fetch_all(&self.pool)
        .await?;

        let mut records = Vec::new();
        for row in rows {
            records.push(QuarantineRecord {
                id: Some(row.get("id")),
                original_path: row.get("original_path"),
                quarantine_path: row.get("quarantine_path"),
                name: row.get("name"),
                size: row.get::<i64, _>("size") as u64,
                deleted_at: row.get("deleted_at"),
                cleanup_operation_id: row.get("cleanup_operation_id"),
                metadata: row
                    .get::<Option<String>, _>("metadata")
                    .and_then(|s| serde_json::from_str(&s).ok()),
            });
        }

        Ok(records)
    }

    pub async fn get_quarantine_record_by_id(
        &self,
        quarantine_id: i64,
    ) -> Result<Option<QuarantineRecord>> {
        let row = sqlx::query(
            r#"
            SELECT id, original_path, quarantine_path, name, size, deleted_at, cleanup_operation_id, metadata
            FROM quarantine_records
            WHERE id = ?
            "#
        )
        .bind(quarantine_id)
        .fetch_optional(&self.pool)
        .await?;

        match row {
            Some(r) => Ok(Some(QuarantineRecord {
                id: Some(r.get("id")),
                original_path: r.get("original_path"),
                quarantine_path: r.get("quarantine_path"),
                name: r.get("name"),
                size: r.get::<i64, _>("size") as u64,
                deleted_at: r.get("deleted_at"),
                cleanup_operation_id: r.get("cleanup_operation_id"),
                metadata: r
                    .get::<Option<String>, _>("metadata")
                    .and_then(|s| serde_json::from_str(&s).ok()),
            })),
            None => Ok(None),
        }
    }

    pub async fn delete_quarantine_record(&self, quarantine_id: i64) -> Result<()> {
        sqlx::query("DELETE FROM quarantine_records WHERE id = ?")
            .bind(quarantine_id)
            .execute(&self.pool)
            .await?;
        Ok(())
    }

    pub async fn get_user_settings(&self) -> Result<UserSettings> {
        let row = sqlx::query(
            r#"
            SELECT theme, scan_hidden_files, scan_system_files, excluded_paths, large_file_thresholds,
                   include_removable_drives, include_network_drives, auto_refresh_drives,
                   quarantine_location, max_quarantine_size, confirm_before_cleanup, show_protected_files
            FROM user_settings
            WHERE id = 1
            "#
        )
        .fetch_optional(&self.pool)
        .await?;

        if let Some(row) = row {
            Ok(UserSettings {
                theme: serde_json::from_str(row.get("theme"))?,
                scan_hidden_files: row.get("scan_hidden_files"),
                scan_system_files: row.get("scan_system_files"),
                excluded_paths: serde_json::from_str(row.get("excluded_paths"))?,
                large_file_thresholds: serde_json::from_str(row.get("large_file_thresholds"))?,
                include_removable_drives: row.get("include_removable_drives"),
                include_network_drives: row.get("include_network_drives"),
                auto_refresh_drives: row.get("auto_refresh_drives"),
                quarantine_location: row.get("quarantine_location"),
                max_quarantine_size: row.get::<i64, _>("max_quarantine_size") as u64,
                confirm_before_cleanup: row.get("confirm_before_cleanup"),
                show_protected_files: row.get("show_protected_files"),
            })
        } else {
            Ok(UserSettings::default())
        }
    }

    pub async fn update_user_settings(&self, settings: &UserSettings) -> Result<()> {
        sqlx::query(
            r#"
            INSERT OR REPLACE INTO user_settings (id, theme, scan_hidden_files, scan_system_files, excluded_paths, large_file_thresholds,
                   include_removable_drives, include_network_drives, auto_refresh_drives,
                   quarantine_location, max_quarantine_size, confirm_before_cleanup, show_protected_files)
            VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            "#
        )
        .bind(serde_json::to_string(&settings.theme)?)
        .bind(settings.scan_hidden_files)
        .bind(settings.scan_system_files)
        .bind(serde_json::to_string(&settings.excluded_paths)?)
        .bind(serde_json::to_string(&settings.large_file_thresholds)?)
        .bind(settings.include_removable_drives)
        .bind(settings.include_network_drives)
        .bind(settings.auto_refresh_drives)
        .bind(&settings.quarantine_location)
        .bind(settings.max_quarantine_size as i64)
        .bind(settings.confirm_before_cleanup)
        .bind(settings.show_protected_files)
        .execute(&self.pool)
        .await?;

        Ok(())
    }

    /// Reclaim database file space by running SQLite VACUUM. Safe, non-destructive.
    pub async fn vacuum_database(&self) -> Result<()> {
        sqlx::query("VACUUM").execute(&self.pool).await?;
        Ok(())
    }

    /// Rebuild all indexes. Safe, non-destructive.
    pub async fn reindex_database(&self) -> Result<()> {
        sqlx::query("REINDEX").execute(&self.pool).await?;
        Ok(())
    }

    pub async fn fetch_expected_hashes(
        &self,
        scan_session_id: i64,
        file_paths: &[(String, RecommendationType)],
    ) -> Result<std::collections::HashMap<String, Option<String>>> {
        let paths: Vec<String> = file_paths.iter().map(|(p, _)| p.clone()).collect();

        if paths.is_empty() {
            return Ok(std::collections::HashMap::new());
        }

        let mut hash_map = std::collections::HashMap::new();

        for chunk in paths.chunks(500) {
            let placeholders = chunk.iter().map(|_| "?").collect::<Vec<_>>().join(",");
            let query = format!(
                r#"
                SELECT path, metadata
                FROM recommendations
                WHERE scan_session_id = ? AND path IN ({})
                "#,
                placeholders
            );

            let mut query_builder = sqlx::query(&query).bind(scan_session_id);
            for path in chunk {
                query_builder = query_builder.bind(path);
            }

            let rows = query_builder.fetch_all(&self.pool).await?;

            for row in rows {
                let path: String = row.get("path");
                let metadata: Option<String> = row.get("metadata");

                let content_hash = metadata
                    .and_then(|m| serde_json::from_str::<serde_json::Value>(&m).ok())
                    .and_then(|v| {
                        v.get("content_hash")
                            .and_then(|h| h.as_str().map(|s| s.to_string()))
                    });

                hash_map.insert(path, content_hash);
            }
        }

        // Fallback to file_records.content_hash when recommendations has no entry (e.g. Duplicate Finder)
        let missing: Vec<String> = paths
            .iter()
            .filter(|p| !hash_map.contains_key(*p))
            .cloned()
            .collect();

        for chunk in missing.chunks(500) {
            let placeholders = chunk.iter().map(|_| "?").collect::<Vec<_>>().join(",");
            let query = format!(
                r#"
                SELECT path, content_hash
                FROM file_records
                WHERE scan_session_id = ? AND path IN ({}) AND content_hash IS NOT NULL
                "#,
                placeholders
            );

            let mut query_builder = sqlx::query(&query).bind(scan_session_id);
            for path in chunk {
                query_builder = query_builder.bind(path);
            }

            let rows = query_builder.fetch_all(&self.pool).await?;
            for row in rows {
                let path: String = row.get("path");
                let content_hash: Option<String> = row.get("content_hash");
                if content_hash.is_some() {
                    hash_map.insert(path, content_hash);
                }
            }
        }

        // Ensure all requested paths are in the map (with None if not found)
        for path in paths {
            hash_map.entry(path).or_insert(None);
        }

        Ok(hash_map)
    }
}
