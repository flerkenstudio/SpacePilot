use crate::models::*;
use crate::storage::Database;
use anyhow::Result;
use blake3;
use rayon::prelude::*;
use sqlx::Row;
use std::collections::HashMap;
use std::collections::HashSet;
use std::fs::File;
use std::io::{BufReader, Read};
use std::path::Path;

const PARTIAL_HASH_SIZE: usize = 64 * 1024;

pub async fn find_duplicates(
    db: &Database,
    scan_session_id: i64,
    min_size: u64,
) -> Result<Vec<DuplicateGroup>> {
    let rows = sqlx::query(
        r#"
        SELECT path, name, size, modified_at, COALESCE(file_index, 0) AS file_index
        FROM file_records
        WHERE scan_session_id = ? AND is_directory = 0 AND size >= ?
        ORDER BY size
        "#,
    )
    .bind(scan_session_id)
    .bind(min_size as i64)
    .fetch_all(db.pool())
    .await?;

    let mut size_groups: HashMap<u64, Vec<FileInfo>> = HashMap::new();

    for row in rows {
        let path: String = row.get("path");
        let name: String = row.get("name");
        let size: i64 = row.get("size");
        let modified_at: i64 = row.get("modified_at");
        let file_index: i64 = row.get("file_index");

        if size > 0 {
            size_groups.entry(size as u64).or_default().push(FileInfo {
                path,
                name,
                size: size as u64,
                modified_at,
                file_index: file_index as u64,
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
                            file_index: file.file_index,
                        });
                }

                for (hash, files) in final_groups {
                    if files.len() > 1 {
                        let size = files[0].size;

                        // Calculate reclaimable space accounting for hard links
                        // Files with the same file_index are hard links to the same data
                        let mut unique_inodes = HashSet::new();
                        let mut reclaimable_files = 0u64;

                        for file in &files {
                            if unique_inodes.insert(file.file_index) {
                                // This is a unique inode (not a hard link to an already counted file)
                                reclaimable_files += 1;
                            }
                        }

                        // We can reclaim space for all but one copy per unique inode
                        // If there are N unique inodes and M total files, we can reclaim (M - N) * size
                        let potential_reclaimable = if unique_inodes.len() > 0 {
                            size * (files.len() as u64 - unique_inodes.len() as u64)
                        } else {
                            0
                        };

                        // Only report as duplicate group if there's actually reclaimable space
                        if potential_reclaimable > 0 {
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
    }

    duplicate_groups.sort_by(|a, b| b.potential_reclaimable.cmp(&a.potential_reclaimable));

    Ok(duplicate_groups)
}

#[derive(Debug, Clone)]
struct FileInfo {
    path: String,
    name: String,
    size: u64,
    modified_at: i64,
    file_index: u64,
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

pub fn format_bytes(bytes: u64) -> String {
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
