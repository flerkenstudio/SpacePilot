use crate::analyzer::Analyzer;
use crate::models::*;
use crate::storage::Database;
use std::sync::Arc;
use tauri::{command, State};

#[command]
pub async fn analyze_storage(
    db: State<'_, Arc<Database>>,
    scan_session_id: i64,
) -> Result<Vec<CategoryStats>, String> {
    let analyzer = Analyzer::new(db.inner().clone());
    analyzer
        .analyze_storage(scan_session_id)
        .await
        .map_err(|e| e.to_string())
}

#[command]
pub async fn get_large_files(
    db: State<'_, Arc<Database>>,
    scan_session_id: i64,
    threshold: u64,
    limit: i64,
) -> Result<Vec<LargeFile>, String> {
    let analyzer = Analyzer::new(db.inner().clone());
    analyzer
        .find_large_files(scan_session_id, threshold, limit)
        .await
        .map_err(|e| e.to_string())
}

#[command]
pub async fn find_duplicates(
    db: State<'_, Arc<Database>>,
    scan_session_id: i64,
    min_size: u64,
) -> Result<Vec<DuplicateGroup>, String> {
    let analyzer = Analyzer::new(db.inner().clone());
    analyzer
        .find_duplicates(scan_session_id, min_size)
        .await
        .map_err(|e| e.to_string())
}

#[command]
pub async fn generate_recommendations(
    db: State<'_, Arc<Database>>,
    scan_session_id: i64,
) -> Result<Vec<Recommendation>, String> {
    let analyzer = Analyzer::new(db.inner().clone());
    let recs = analyzer
        .generate_recommendations(scan_session_id)
        .await
        .map_err(|e| e.to_string())?;
    db.replace_recommendations(scan_session_id, &recs)
        .await
        .map_err(|e| e.to_string())?;
    db.get_recommendations(scan_session_id)
        .await
        .map_err(|e| e.to_string())
}

#[command]
pub async fn get_folder_tree(
    db: State<'_, Arc<Database>>,
    scan_session_id: i64,
    drive_letter: String,
    max_depth: u32,
) -> Result<Vec<crate::analyzer::storage::FolderNode>, String> {
    crate::analyzer::storage::get_folder_tree(db.inner(), scan_session_id, &drive_letter, max_depth)
        .await
        .map_err(|e| e.to_string())
}

#[command]
pub async fn get_extension_stats(
    db: State<'_, Arc<Database>>,
    scan_session_id: i64,
    drive_letter: String,
) -> Result<Vec<crate::analyzer::storage::ExtensionStat>, String> {
    crate::analyzer::storage::get_extension_stats(db.inner(), scan_session_id, &drive_letter)
        .await
        .map_err(|e| e.to_string())
}
