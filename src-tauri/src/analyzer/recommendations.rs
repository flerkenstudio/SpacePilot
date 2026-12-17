use crate::models::*;
use crate::safety::SafetyEngine;
use crate::storage::Database;
use anyhow::Result;
use blake3;
use rayon::prelude::*;
use sqlx::Row;
use std::collections::HashMap;
use std::fs::File;
use std::io::{BufReader, Read};

const PARTIAL_HASH_SIZE: usize = 64 * 1024;

/// Compute BLAKE3 hash of file content for TOCTOU protection
fn compute_content_hash(path: &str) -> Result<String> {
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

pub async fn generate_recommendations(
    db: &Database,
    scan_session_id: i64,
) -> Result<Vec<Recommendation>> {
    let mut recommendations = Vec::new();

    recommendations.extend(find_temporary_files(db, scan_session_id).await?);
    recommendations.extend(find_app_caches(db, scan_session_id).await?);
    recommendations.extend(find_crash_dumps(db, scan_session_id).await?);
    recommendations.extend(find_old_logs(db, scan_session_id).await?);
    recommendations.extend(find_installer_files(db, scan_session_id).await?);
    recommendations.extend(find_browser_caches(db, scan_session_id).await?);
    recommendations.extend(find_recycle_bin(db, scan_session_id).await?);
    recommendations.extend(find_empty_folders(db, scan_session_id).await?);
    recommendations.extend(find_duplicate_files(db, scan_session_id).await?);
    recommendations.extend(find_large_files_recommendation(db, scan_session_id).await?);
    recommendations.extend(find_old_downloads(db, scan_session_id).await?);

    let safety = SafetyEngine::new();
    for rec in &mut recommendations {
        rec.is_eligible = safety.is_cleanup_allowed(&rec.path, rec.rec_type);
        if !rec.is_eligible {
            rec.risk_level = RiskLevel::Red;
        }
    }

    Ok(recommendations)
}

async fn find_temporary_files(db: &Database, scan_session_id: i64) -> Result<Vec<Recommendation>> {
    let rows = sqlx::query(
        r#"
        SELECT path, name, size, modified_at, parent_path
        FROM file_records
        WHERE scan_session_id = ? 
        AND is_directory = 0
        AND (
            extension IN ('tmp', 'temp', 'bak', 'old', 'dmp', 'crashdump')
            OR parent_path LIKE '%\\Temp\\%'
            OR parent_path LIKE '%\\Temporary Files\\%'
            OR parent_path LIKE '%\\tmp\\%'
        )
        "#,
    )
    .bind(scan_session_id)
    .fetch_all(db.pool())
    .await?;

    let mut total_size = 0u64;
    let mut files = Vec::new();

    for row in rows {
        let path: String = row.get("path");
        let name: String = row.get("name");
        let size: i64 = row.get("size");
        let modified_at: i64 = row.get("modified_at");
        let parent_path: String = row.get("parent_path");

        total_size += size as u64;
        files.push((path, name, size as u64, modified_at, parent_path));
    }

    if total_size == 0 {
        return Ok(Vec::new());
    }

    let file_count = files.len();
    let description = format!(
        "Found {} temporary files ({})",
        file_count,
        format_bytes(total_size)
    );

    let mut recs = Vec::new();
    for (path, name, size, modified_at, parent_path) in files {
        let age_days = (chrono::Utc::now().timestamp() - modified_at) / 86400;
        let risk = if age_days > 7 {
            RiskLevel::Green
        } else {
            RiskLevel::Yellow
        };

        let content_hash = compute_content_hash(&path).unwrap_or_default();

        recs.push(Recommendation {
            id: None,
            rec_type: RecommendationType::TemporaryFiles,
            path: path.clone(),
            name,
            size,
            category: FileCategory::Temporary,
            risk_level: risk,
            reason: "Temporary file detected in system or application temp directories".to_string(),
            description: format!("Temporary file, {} days old", age_days),
            estimated_reclaimable: size,
            is_eligible: true,
            scan_session_id,
            metadata: Some(serde_json::json!({
                "parent_path": parent_path,
                "age_days": age_days,
                "content_hash": content_hash,
            })),
        });
    }

    Ok(recs)
}

async fn find_app_caches(db: &Database, scan_session_id: i64) -> Result<Vec<Recommendation>> {
    let cache_paths = [
        "\\AppData\\Local\\Cache\\",
        "\\AppData\\LocalLow\\",
        "\\AppData\\Roaming\\Cache\\",
        "\\Local\\Cache\\",
        "\\Cache\\",
        "\\cache\\",
        "\\CachedData\\",
        "\\cached_data\\",
    ];

    let mut conditions = Vec::new();
    for path in &cache_paths {
        conditions.push(format!(
            "parent_path LIKE '%{}%'",
            path.replace('\\', "\\\\")
        ));
    }

    let query = format!(
        r#"
        SELECT path, name, size, modified_at, parent_path
        FROM file_records
        WHERE scan_session_id = ? 
        AND is_directory = 0
        AND ({})
        "#,
        conditions.join(" OR ")
    );

    let rows = sqlx::query(&query)
        .bind(scan_session_id)
        .fetch_all(db.pool())
        .await?;

    let mut total_size = 0u64;
    let mut files = Vec::new();

    for row in rows {
        let path: String = row.get("path");
        let name: String = row.get("name");
        let size: i64 = row.get("size");
        let modified_at: i64 = row.get("modified_at");
        let parent_path: String = row.get("parent_path");

        total_size += size as u64;
        files.push((path, name, size as u64, modified_at, parent_path));
    }

    if total_size == 0 {
        return Ok(Vec::new());
    }

    let mut recs = Vec::new();
    for (path, name, size, modified_at, parent_path) in files {
        let age_days = (chrono::Utc::now().timestamp() - modified_at) / 86400;
        let risk = if age_days > 30 {
            RiskLevel::Green
        } else {
            RiskLevel::Yellow
        };

        let content_hash = compute_content_hash(&path).unwrap_or_default();

        recs.push(Recommendation {
            id: None,
            rec_type: RecommendationType::AppCache,
            path: path.clone(),
            name,
            size,
            category: FileCategory::Temporary,
            risk_level: risk,
            reason: "Application cache file detected".to_string(),
            description: format!("Cache file, {} days old", age_days),
            estimated_reclaimable: size,
            is_eligible: true,
            scan_session_id,
            metadata: Some(serde_json::json!({
                "parent_path": parent_path,
                "age_days": age_days,
                "content_hash": content_hash,
            })),
        });
    }

    Ok(recs)
}

async fn find_crash_dumps(db: &Database, scan_session_id: i64) -> Result<Vec<Recommendation>> {
    let rows = sqlx::query(
        r#"
        SELECT path, name, size, modified_at, parent_path
        FROM file_records
        WHERE scan_session_id = ? 
        AND is_directory = 0
        AND (
            extension IN ('dmp', 'mdmp', 'hdmp')
            OR name LIKE '%.dmp'
            OR name LIKE '%crash%'
            OR parent_path LIKE '%\\Minidump\\%'
            OR parent_path LIKE '%\\CrashDumps\\%'
            OR parent_path LIKE '%\\CrashReports\\%'
        )
        "#,
    )
    .bind(scan_session_id)
    .fetch_all(db.pool())
    .await?;

    let mut recs = Vec::new();
    for row in rows {
        let path: String = row.get("path");
        let name: String = row.get("name");
        let size: i64 = row.get("size");
        let modified_at: i64 = row.get("modified_at");
        let parent_path: String = row.get("parent_path");

        let age_days = (chrono::Utc::now().timestamp() - modified_at) / 86400;
        let risk = if age_days > 30 {
            RiskLevel::Green
        } else {
            RiskLevel::Yellow
        };

        let content_hash = compute_content_hash(&path).unwrap_or_default();

        recs.push(Recommendation {
            id: None,
            rec_type: RecommendationType::CrashDumps,
            path: path.clone(),
            name,
            size: size as u64,
            category: FileCategory::Temporary,
            risk_level: risk,
            reason: "Crash dump file detected".to_string(),
            description: format!("Crash dump, {} days old", age_days),
            estimated_reclaimable: size as u64,
            is_eligible: true,
            scan_session_id,
            metadata: Some(serde_json::json!({
                "parent_path": parent_path,
                "age_days": age_days,
                "content_hash": content_hash,
            })),
        });
    }

    Ok(recs)
}

async fn find_old_logs(db: &Database, scan_session_id: i64) -> Result<Vec<Recommendation>> {
    let rows = sqlx::query(
        r#"
        SELECT path, name, size, modified_at, parent_path
        FROM file_records
        WHERE scan_session_id = ? 
        AND is_directory = 0
        AND (
            extension IN ('log', 'logs')
            OR name LIKE '%.log'
            OR name LIKE '%log%'
            OR parent_path LIKE '%\\Logs\\%'
            OR parent_path LIKE '%\\logs\\%'
            OR parent_path LIKE '%\\LogFiles\\%'
        )
        "#,
    )
    .bind(scan_session_id)
    .fetch_all(db.pool())
    .await?;

    let mut recs = Vec::new();
    for row in rows {
        let path: String = row.get("path");
        let name: String = row.get("name");
        let size: i64 = row.get("size");
        let modified_at: i64 = row.get("modified_at");
        let parent_path: String = row.get("parent_path");

        let age_days = (chrono::Utc::now().timestamp() - modified_at) / 86400;
        let risk = if age_days > 90 {
            RiskLevel::Green
        } else {
            RiskLevel::Yellow
        };

        let content_hash = compute_content_hash(&path).unwrap_or_default();

        recs.push(Recommendation {
            id: None,
            rec_type: RecommendationType::OldLogs,
            path: path.clone(),
            name,
            size: size as u64,
            category: FileCategory::Temporary,
            risk_level: risk,
            reason: "Old log file detected".to_string(),
            description: format!("Log file, {} days old", age_days),
            estimated_reclaimable: size as u64,
            is_eligible: true,
            scan_session_id,
            metadata: Some(serde_json::json!({
                "parent_path": parent_path,
                "age_days": age_days,
                "content_hash": content_hash,
            })),
        });
    }

    Ok(recs)
}

async fn find_installer_files(db: &Database, scan_session_id: i64) -> Result<Vec<Recommendation>> {
    let rows = sqlx::query(
        r#"
        SELECT path, name, size, modified_at, parent_path
        FROM file_records
        WHERE scan_session_id = ? 
        AND is_directory = 0
        AND (
            extension IN ('msi', 'exe', 'msp')
            OR name LIKE '%setup%.exe'
            OR name LIKE '%install%.exe'
            OR name LIKE '%update%.exe'
            OR parent_path LIKE '%\\Downloads\\%'
            OR parent_path LIKE '%\\Installers\\%'
        )
        AND size > 10485760
        "#,
    )
    .bind(scan_session_id)
    .fetch_all(db.pool())
    .await?;

    let mut recs = Vec::new();
    for row in rows {
        let path: String = row.get("path");
        let name: String = row.get("name");
        let size: i64 = row.get("size");
        let modified_at: i64 = row.get("modified_at");
        let parent_path: String = row.get("parent_path");

        let age_days = (chrono::Utc::now().timestamp() - modified_at) / 86400;
        let risk = if age_days > 180 {
            RiskLevel::Yellow
        } else {
            RiskLevel::Red
        };

        let content_hash = compute_content_hash(&path).unwrap_or_default();

        recs.push(Recommendation {
            id: None,
            rec_type: RecommendationType::InstallerFiles,
            path: path.clone(),
            name,
            size: size as u64,
            category: FileCategory::Applications,
            risk_level: risk,
            reason: "Old installer or setup file detected".to_string(),
            description: format!("Installer file, {} days old", age_days),
            estimated_reclaimable: size as u64,
            is_eligible: risk != RiskLevel::Red,
            scan_session_id,
            metadata: Some(serde_json::json!({
                "parent_path": parent_path,
                "age_days": age_days,
                "content_hash": content_hash,
            })),
        });
    }

    Ok(recs)
}

async fn find_browser_caches(db: &Database, scan_session_id: i64) -> Result<Vec<Recommendation>> {
    let browser_paths = [
        "\\AppData\\Local\\Google\\Chrome\\User Data\\Default\\Cache\\",
        "\\AppData\\Local\\Microsoft\\Edge\\User Data\\Default\\Cache\\",
        "\\AppData\\Local\\Mozilla\\Firefox\\Profiles\\",
        "\\AppData\\Local\\BraveSoftware\\Brave-Browser\\User Data\\Default\\Cache\\",
        "\\AppData\\Local\\Opera Software\\Opera Stable\\Cache\\",
        "\\AppData\\Local\\Vivaldi\\User Data\\Default\\Cache\\",
    ];

    let mut conditions = Vec::new();
    for path in &browser_paths {
        conditions.push(format!(
            "parent_path LIKE '%{}%'",
            path.replace('\\', "\\\\")
        ));
    }

    let query = format!(
        r#"
        SELECT path, name, size, modified_at, parent_path
        FROM file_records
        WHERE scan_session_id = ? 
        AND is_directory = 0
        AND ({})
        "#,
        conditions.join(" OR ")
    );

    let rows = sqlx::query(&query)
        .bind(scan_session_id)
        .fetch_all(db.pool())
        .await?;

    let mut recs = Vec::new();
    for row in rows {
        let path: String = row.get("path");
        let name: String = row.get("name");
        let size: i64 = row.get("size");
        let modified_at: i64 = row.get("modified_at");
        let parent_path: String = row.get("parent_path");

        let age_days = (chrono::Utc::now().timestamp() - modified_at) / 86400;
        let risk = if age_days > 7 {
            RiskLevel::Green
        } else {
            RiskLevel::Yellow
        };

        let content_hash = compute_content_hash(&path).unwrap_or_default();

        recs.push(Recommendation {
            id: None,
            rec_type: RecommendationType::BrowserCache,
            path: path.clone(),
            name,
            size: size as u64,
            category: FileCategory::Temporary,
            risk_level: risk,
            reason: "Browser cache file detected".to_string(),
            description: format!("Browser cache, {} days old", age_days),
            estimated_reclaimable: size as u64,
            is_eligible: true,
            scan_session_id,
            metadata: Some(serde_json::json!({
                "parent_path": parent_path,
                "age_days": age_days,
                "content_hash": content_hash,
            })),
        });
    }

    Ok(recs)
}

async fn find_recycle_bin(db: &Database, scan_session_id: i64) -> Result<Vec<Recommendation>> {
    let rows = sqlx::query(
        r#"
        SELECT path, name, size, modified_at, parent_path
        FROM file_records
        WHERE scan_session_id = ? 
        AND is_directory = 0
        AND parent_path LIKE '%\\$RECYCLE.BIN\\%'
        "#,
    )
    .bind(scan_session_id)
    .fetch_all(db.pool())
    .await?;

    let mut recs = Vec::new();
    for row in rows {
        let path: String = row.get("path");
        let name: String = row.get("name");
        let size: i64 = row.get("size");
        let modified_at: i64 = row.get("modified_at");
        let parent_path: String = row.get("parent_path");

        let age_days = (chrono::Utc::now().timestamp() - modified_at) / 86400;

        let content_hash = compute_content_hash(&path).unwrap_or_default();

        recs.push(Recommendation {
            id: None,
            rec_type: RecommendationType::RecycleBin,
            path: path.clone(),
            name,
            size: size as u64,
            category: FileCategory::Temporary,
            risk_level: RiskLevel::Green,
            reason: "File in Recycle Bin".to_string(),
            description: format!("Recycle Bin item, {} days old", age_days),
            estimated_reclaimable: size as u64,
            is_eligible: true,
            scan_session_id,
            metadata: Some(serde_json::json!({
                "parent_path": parent_path,
                "age_days": age_days,
                "content_hash": content_hash,
            })),
        });
    }

    Ok(recs)
}

async fn find_empty_folders(db: &Database, scan_session_id: i64) -> Result<Vec<Recommendation>> {
    let rows = sqlx::query(
        r#"
        SELECT path, name, modified_at, parent_path
        FROM folder_records
        WHERE scan_session_id = ? 
        AND file_count = 0 
        AND directory_count = 0
        "#,
    )
    .bind(scan_session_id)
    .fetch_all(db.pool())
    .await?;

    let mut recs = Vec::new();
    for row in rows {
        let path: String = row.get("path");
        let name: String = row.get("name");
        let modified_at: i64 = row.get("modified_at");
        let parent_path: String = row.get("parent_path");

        let age_days = (chrono::Utc::now().timestamp() - modified_at) / 86400;

        recs.push(Recommendation {
            id: None,
            rec_type: RecommendationType::EmptyFolders,
            path: path.clone(),
            name,
            size: 0,
            category: FileCategory::Other,
            risk_level: RiskLevel::Yellow,
            reason: "Empty folder detected".to_string(),
            description: format!("Empty folder, {} days old", age_days),
            estimated_reclaimable: 0,
            is_eligible: true,
            scan_session_id,
            metadata: Some(serde_json::json!({
                "parent_path": parent_path,
                "age_days": age_days,
                "content_hash": "",
            })),
        });
    }

    Ok(recs)
}

async fn find_duplicate_files(db: &Database, scan_session_id: i64) -> Result<Vec<Recommendation>> {
    let rows = sqlx::query(
        r#"
        SELECT path, name, size, modified_at
        FROM file_records
        WHERE scan_session_id = ? AND is_directory = 0 AND size > 0
        ORDER BY size
        "#,
    )
    .bind(scan_session_id)
    .fetch_all(db.pool())
    .await?;

    let mut size_groups: HashMap<u64, Vec<FileInfo>> = HashMap::new();

    for row in rows {
        let path: String = row.get("path");
        let name: String = row.get("name");
        let size: i64 = row.get("size");
        let modified_at: i64 = row.get("modified_at");

        if size > 0 {
            size_groups.entry(size as u64).or_default().push(FileInfo {
                path,
                name,
                size: size as u64,
                modified_at,
            });
        }
    }

    let candidate_groups: Vec<Vec<FileInfo>> = size_groups
        .into_values()
        .filter(|files| files.len() > 1)
        .collect();

    let mut duplicate_groups = Vec::new();

    for group in candidate_groups {
        let partial_hashes = compute_partial_hashes(&group).await?;
        let mut hash_groups: HashMap<String, Vec<FileInfo>> = HashMap::new();

        for (file, hash) in group.into_iter().zip(partial_hashes) {
            hash_groups.entry(hash).or_default().push(file);
        }

        for (_, files) in hash_groups {
            if files.len() > 1 {
                let full_hashes = compute_full_hashes(&files).await?;
                let mut final_groups: HashMap<String, Vec<DuplicateFile>> = HashMap::new();

                for (file, hash) in files.into_iter().zip(full_hashes) {
                    final_groups
                        .entry(hash.clone())
                        .or_default()
                        .push(DuplicateFile {
                            path: file.path.clone(),
                            name: file.name,
                            size: file.size,
                            modified_at: file.modified_at,
                            hash: hash.clone(),
                        });
                }

                for (hash, files) in final_groups {
                    if files.len() > 1 {
                        let size = files[0].size;
                        let potential_reclaimable = size * (files.len() as u64 - 1);

                        duplicate_groups.push(DuplicateGroup {
                            id: None,
                            hash,
                            size,
                            file_count: files.len() as u32,
                            files,
                            potential_reclaimable,
                        });
                    }
                }
            }
        }
    }

    duplicate_groups.sort_by(|a, b| b.potential_reclaimable.cmp(&a.potential_reclaimable));

    let mut recs = Vec::new();
    for group in duplicate_groups {
        for file in &group.files {
            let age_days = (chrono::Utc::now().timestamp() - file.modified_at) / 86400;

            recs.push(Recommendation {
                id: None,
                rec_type: RecommendationType::DuplicateFiles,
                path: file.path.clone(),
                name: file.name.clone(),
                size: file.size,
                category: FileCategory::Other,
                risk_level: RiskLevel::Yellow,
                reason: "Verified duplicate file (identical content)".to_string(),
                description: format!("Verified duplicate, {} days old", age_days),
                estimated_reclaimable: file.size,
                is_eligible: false,
                scan_session_id,
                metadata: Some(serde_json::json!({
                    "duplicate_group_hash": group.hash,
                    "duplicate_group_size": group.size,
                    "duplicate_count": group.file_count,
                    "potential_reclaimable": group.potential_reclaimable,
                    "age_days": age_days,
                    "content_hash": file.hash,
                })),
            });
        }
    }

    Ok(recs)
}

#[derive(Debug, Clone)]
struct FileInfo {
    path: String,
    name: String,
    size: u64,
    modified_at: i64,
}

#[derive(Debug, Clone)]
struct DuplicateFile {
    path: String,
    name: String,
    size: u64,
    modified_at: i64,
    hash: String,
}

#[derive(Debug, Clone)]
struct DuplicateGroup {
    id: Option<i64>,
    hash: String,
    size: u64,
    file_count: u32,
    files: Vec<DuplicateFile>,
    potential_reclaimable: u64,
}

async fn compute_partial_hashes(files: &[FileInfo]) -> Result<Vec<String>> {
    let results: Vec<Result<String>> = files
        .par_iter()
        .map(|file| compute_partial_hash(&file.path))
        .collect();

    let mut hashes = Vec::new();
    for result in results {
        hashes.push(result?);
    }

    Ok(hashes)
}

fn compute_partial_hash(path: &str) -> Result<String> {
    let file = File::open(path)?;
    let mut reader = BufReader::new(file);
    let mut buffer = vec![0u8; PARTIAL_HASH_SIZE];
    let bytes_read = reader.read(&mut buffer)?;
    buffer.truncate(bytes_read);

    let hash = blake3::hash(&buffer);
    Ok(hash.to_hex().to_string())
}

async fn compute_full_hashes(files: &[FileInfo]) -> Result<Vec<String>> {
    let results: Vec<Result<String>> = files
        .par_iter()
        .map(|file| compute_full_hash(&file.path))
        .collect();

    let mut hashes = Vec::new();
    for result in results {
        hashes.push(result?);
    }

    Ok(hashes)
}

fn compute_full_hash(path: &str) -> Result<String> {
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

async fn find_large_files_recommendation(
    db: &Database,
    scan_session_id: i64,
) -> Result<Vec<Recommendation>> {
    let rows = sqlx::query(
        r#"
        SELECT path, name, size, extension, category, modified_at, parent_path
        FROM file_records
        WHERE scan_session_id = ? 
        AND is_directory = 0
        AND size > 1073741824
        ORDER BY size DESC
        LIMIT 50
        "#,
    )
    .bind(scan_session_id)
    .fetch_all(db.pool())
    .await?;

    let mut recs = Vec::new();
    for row in rows {
        let path: String = row.get("path");
        let name: String = row.get("name");
        let size: i64 = row.get("size");
        let extension: String = row.get("extension");
        let category: String = row.get("category");
        let modified_at: i64 = row.get("modified_at");
        let parent_path: String = row.get("parent_path");

        let age_days = (chrono::Utc::now().timestamp() - modified_at) / 86400;

        let content_hash = compute_content_hash(&path).unwrap_or_default();

        recs.push(Recommendation {
            id: None,
            rec_type: RecommendationType::LargeFiles,
            path: path.clone(),
            name,
            size: size as u64,
            category: serde_json::from_str(&category).unwrap_or(FileCategory::Other),
            risk_level: RiskLevel::Red,
            reason: "Large file detected - informational only".to_string(),
            description: format!(
                "Large {} file ({}), {} days old",
                extension,
                format_bytes(size as u64),
                age_days
            ),
            estimated_reclaimable: 0,
            is_eligible: false,
            scan_session_id,
            metadata: Some(serde_json::json!({
                "extension": extension,
                "parent_path": parent_path,
                "age_days": age_days,
                "informational": true,
                "content_hash": content_hash,
            })),
        });
    }

    Ok(recs)
}

async fn find_old_downloads(db: &Database, scan_session_id: i64) -> Result<Vec<Recommendation>> {
    let rows = sqlx::query(
        r#"
        SELECT path, name, size, modified_at, parent_path
        FROM file_records
        WHERE scan_session_id = ? 
        AND is_directory = 0
        AND parent_path LIKE '%\\Downloads\\%'
        AND size > 1048576
        "#,
    )
    .bind(scan_session_id)
    .fetch_all(db.pool())
    .await?;

    let mut recs = Vec::new();
    for row in rows {
        let path: String = row.get("path");
        let name: String = row.get("name");
        let size: i64 = row.get("size");
        let modified_at: i64 = row.get("modified_at");
        let parent_path: String = row.get("parent_path");

        let age_days = (chrono::Utc::now().timestamp() - modified_at) / 86400;
        let risk = if age_days > 180 {
            RiskLevel::Yellow
        } else {
            RiskLevel::Red
        };

        let content_hash = compute_content_hash(&path).unwrap_or_default();

        recs.push(Recommendation {
            id: None,
            rec_type: RecommendationType::OldDownloads,
            path: path.clone(),
            name,
            size: size as u64,
            category: FileCategory::Other,
            risk_level: risk,
            reason: "Old file in Downloads folder".to_string(),
            description: format!("Download file, {} days old", age_days),
            estimated_reclaimable: size as u64,
            is_eligible: risk != RiskLevel::Red,
            scan_session_id,
            metadata: Some(serde_json::json!({
                "parent_path": parent_path,
                "age_days": age_days,
                "content_hash": content_hash,
            })),
        });
    }

    Ok(recs)
}

fn format_bytes(bytes: u64) -> String {
    const UNITS: &[&str] = &["B", "KB", "MB", "GB", "TB"];
    let mut size = bytes as f64;
    let mut unit_index = 0;

    while size >= 1024.0 && unit_index < UNITS.len() - 1 {
        size /= 1024.0;
        unit_index += 1;
    }

    if unit_index == 0 {
        format!("{} {}", size as u64, UNITS[unit_index])
    } else {
        format!("{:.2} {}", size, UNITS[unit_index])
    }
}
