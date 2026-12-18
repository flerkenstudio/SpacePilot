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
    let drive_root = format!("{}:\\", drive_letter);

    for row in rows {
        let path: String = row.get("path");
        let name: String = row.get("name");
        let size: i64 = row.get("size");
        let file_count: i64 = row.get("file_count");
        let directory_count: i64 = row.get("directory_count");
        let modified_at: i64 = row.get("modified_at");
        let parent_path: String = row.get("parent_path");

        let rel = path
            .strip_prefix(&drive_root)
            .unwrap_or(&path)
            .trim_matches('\\');
        let depth = if rel.is_empty() {
            0
        } else {
            rel.split('\\').count() as u32
        };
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

    let mut children_by_parent: std::collections::HashMap<String, Vec<String>> =
        std::collections::HashMap::new();
    let mut root_paths: Vec<String> = Vec::new();

    for (path, node) in &nodes {
        let is_root = node.parent_path.is_empty() || !nodes.contains_key(&node.parent_path);
        if is_root {
            root_paths.push(path.clone());
        } else {
            children_by_parent
                .entry(node.parent_path.clone())
                .or_default()
                .push(path.clone());
        }
    }

    fn build_subtree(
        path: &str,
        nodes: &std::collections::HashMap<String, FolderNode>,
        children_by_parent: &std::collections::HashMap<String, Vec<String>>,
    ) -> Option<FolderNode> {
        let mut node = nodes.get(path)?.clone();
        if let Some(child_paths) = children_by_parent.get(path) {
            let mut children: Vec<FolderNode> = child_paths
                .iter()
                .filter_map(|cp| build_subtree(cp, nodes, children_by_parent))
                .collect();
            children.sort_by(|a, b| b.size.cmp(&a.size));
            node.children = children;
        }
        Some(node)
    }

    let mut roots: Vec<FolderNode> = root_paths
        .iter()
        .filter_map(|rp| build_subtree(rp, &nodes, &children_by_parent))
        .collect();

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

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::{FolderRecord, ScanSession, ScanSessionStatus, ScanType};
    use sqlx::SqlitePool;

    #[tokio::test]
    async fn test_get_folder_tree_includes_nested_children_sorted_by_size() {
        let dir = tempfile::tempdir().unwrap();
        let db_path = dir.path().join("tree.db");
        let pool = SqlitePool::connect(&format!("sqlite://{}?mode=rwc", db_path.display()))
            .await
            .unwrap();
        sqlx::migrate!("./migrations").run(&pool).await.unwrap();
        let db = Database::new(pool);

        let sid = db
            .create_scan_session(&ScanSession {
                id: None,
                drive_letters: vec!["C".to_string()],
                started_at: 1,
                completed_at: Some(2),
                status: ScanSessionStatus::Completed,
                total_files: 10,
                total_directories: 3,
                total_size: 1000,
                error_count: 0,
                scan_type: ScanType::Full,
            })
            .await
            .unwrap();

        db.insert_folder_records(&[
            FolderRecord {
                id: None,
                path: "C:\\Projects".to_string(),
                name: "Projects".to_string(),
                size: 800,
                file_count: 5,
                directory_count: 2,
                modified_at: 1,
                parent_path: "C:\\".to_string(),
                drive_letter: "C".to_string(),
                scan_session_id: sid,
            },
            FolderRecord {
                id: None,
                path: "C:\\Projects\\Small".to_string(),
                name: "Small".to_string(),
                size: 200,
                file_count: 1,
                directory_count: 0,
                modified_at: 1,
                parent_path: "C:\\Projects".to_string(),
                drive_letter: "C".to_string(),
                scan_session_id: sid,
            },
            FolderRecord {
                id: None,
                path: "C:\\Projects\\Large".to_string(),
                name: "Large".to_string(),
                size: 600,
                file_count: 4,
                directory_count: 0,
                modified_at: 1,
                parent_path: "C:\\Projects".to_string(),
                drive_letter: "C".to_string(),
                scan_session_id: sid,
            },
        ])
        .await
        .unwrap();

        let tree = get_folder_tree(&db, sid, "C", 3).await.unwrap();
        assert_eq!(tree.len(), 1);
        assert_eq!(tree[0].name, "Projects");
        assert_eq!(tree[0].children.len(), 2);
        assert_eq!(tree[0].children[0].name, "Large");
        assert_eq!(tree[0].children[1].name, "Small");
    }
}
