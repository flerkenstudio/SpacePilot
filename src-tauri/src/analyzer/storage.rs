use crate::models::*;
use crate::storage::Database;
use anyhow::Result;
use sqlx::Row;

pub async fn get_folder_tree(
    db: &Database,
    scan_session_id: i64,
    drive_letter: &str,
    max_depth: u32,
) -> Result<Vec<FolderNode>> {
    let rows = sqlx::query(
        r#"
        SELECT path, name, size, file_count, directory_count, modified_at, parent_path
        FROM folder_records
        WHERE scan_session_id = ? AND drive_letter = ?
        ORDER BY path
        "#,
    )
    .bind(scan_session_id)
    .bind(drive_letter)
    .fetch_all(db.pool())
    .await?;

    let mut nodes: std::collections::HashMap<String, FolderNode> = std::collections::HashMap::new();

    for row in rows {
        let path: String = row.get("path");
        let name: String = row.get("name");
        let size: i64 = row.get("size");
        let file_count: i64 = row.get("file_count");
        let directory_count: i64 = row.get("directory_count");
        let modified_at: i64 = row.get("modified_at");
        let parent_path: String = row.get("parent_path");

        let depth = path.matches('\\').count() as u32;
        if depth > max_depth {
            continue;
        }

        nodes.insert(
            path.clone(),
            FolderNode {
                path,
                name,
                size: size as u64,
                file_count: file_count as u64,
                directory_count: directory_count as u64,
                modified_at,
                parent_path,
                children: Vec::new(),
            },
        );
    }

    let mut roots = Vec::new();
    let mut node_map: std::collections::HashMap<String, FolderNode> = nodes;
    let mut child_links: Vec<(String, String)> = Vec::new();

    for (path, node) in node_map.iter() {
        let is_root =
            node.parent_path.is_empty() || node.parent_path == format!("{}:\\", drive_letter);
        if is_root {
            roots.push(node.clone());
        } else {
            child_links.push((path.clone(), node.parent_path.clone()));
        }
    }

    for (path, parent_path) in child_links {
        let node = node_map.get(&path).cloned();
        if let Some(node) = node {
            if let Some(parent) = node_map.get_mut(&parent_path) {
                parent.children.push(node);
            }
        }
    }

    roots.sort_by(|a, b| b.size.cmp(&a.size));

    Ok(roots)
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct FolderNode {
    pub path: String,
    pub name: String,
    pub size: u64,
    pub file_count: u64,
    pub directory_count: u64,
    pub modified_at: i64,
    pub parent_path: String,
    pub children: Vec<FolderNode>,
}

pub async fn get_extension_stats(
    db: &Database,
    scan_session_id: i64,
    drive_letter: &str,
) -> Result<Vec<ExtensionStat>> {
    let rows = sqlx::query(
        r#"
        SELECT extension, COUNT(*) as count, SUM(size) as total_size
        FROM file_records
        WHERE scan_session_id = ? AND drive_letter = ? AND is_directory = 0
        GROUP BY extension
        ORDER BY total_size DESC
        LIMIT 50
        "#,
    )
    .bind(scan_session_id)
    .bind(drive_letter)
    .fetch_all(db.pool())
    .await?;

    let mut stats = Vec::new();
    for row in rows {
        stats.push(ExtensionStat {
            extension: row.get("extension"),
            count: row.get::<i64, _>("count") as u64,
            total_size: row.get::<i64, _>("total_size") as u64,
        });
    }

    Ok(stats)
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct ExtensionStat {
    pub extension: String,
    pub count: u64,
    pub total_size: u64,
}
