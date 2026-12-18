use crate::cleanup::CleanupEngine;
use crate::models::*;
use crate::safety::SafetyEngine;
use crate::storage::Database;
use serde::Deserialize;
use std::path::PathBuf;
use std::sync::Arc;
use tauri::{command, State};

#[derive(Deserialize)]
pub struct CleanupFileRequest {
    path: String,
    rec_type: RecommendationType,
}

async fn create_cleanup_engine(db: &Database) -> CleanupEngine {
    let default_dir = directories::ProjectDirs::from("com", "spacepilot", "SpacePilot")
        .map(|dirs| dirs.data_dir().join("quarantine"))
        .unwrap_or_else(|| PathBuf::from("C:\\SpacePilot_Quarantine"));

    let quarantine_dir = match db.get_user_settings().await {
        Ok(settings) if !settings.quarantine_location.trim().is_empty() => {
            let custom = PathBuf::from(settings.quarantine_location.trim());
            let safety = SafetyEngine::new();
            if custom.is_absolute()
                && !safety.is_protected(&custom.to_string_lossy())
                && !safety.is_reparse_point(&custom)
            {
                custom
            } else {
                default_dir
            }
        }
        _ => default_dir,
    };

    CleanupEngine::new(db.clone(), quarantine_dir)
}

#[command]
pub async fn cleanup_files(
    db: State<'_, Arc<Database>>,
    scan_session_id: i64,
    file_requests: Vec<CleanupFileRequest>,
    method: String,
) -> Result<CleanupOperation, String> {
    let engine = create_cleanup_engine(db.inner()).await;
    let method = match method.as_str() {
        "recycle_bin" => CleanupMethod::RecycleBin,
        "quarantine" => CleanupMethod::Quarantine,
        "permanent" => CleanupMethod::Permanent,
        _ => CleanupMethod::RecycleBin,
    };

    let file_paths: Vec<(String, RecommendationType)> = file_requests
        .into_iter()
        .map(|r| (r.path, r.rec_type))
        .collect();

    engine
        .cleanup_files(scan_session_id, file_paths, method)
        .await
        .map_err(|e| e.to_string())
}

#[command]
pub async fn restore_from_quarantine(
    db: State<'_, Arc<Database>>,
    quarantine_id: i64,
) -> Result<(), String> {
    let engine = create_cleanup_engine(db.inner()).await;
    engine
        .restore_from_quarantine(quarantine_id)
        .await
        .map_err(|e| e.to_string())
}

#[command]
pub async fn get_quarantine_size(db: State<'_, Arc<Database>>) -> Result<u64, String> {
    let engine = create_cleanup_engine(db.inner()).await;
    engine
        .get_quarantine_size()
        .await
        .map_err(|e| e.to_string())
}

#[command]
pub async fn clear_quarantine(
    db: State<'_, Arc<Database>>,
    older_than_days: Option<i64>,
) -> Result<u32, String> {
    let engine = create_cleanup_engine(db.inner()).await;
    engine
        .clear_quarantine(older_than_days)
        .await
        .map_err(|e| e.to_string())
}
