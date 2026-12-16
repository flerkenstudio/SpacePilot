use crate::cleanup::CleanupEngine;
use crate::models::*;
use crate::storage::Database;
use serde::Deserialize;
use std::sync::Arc;
use tauri::{command, State};
use tokio::sync::Mutex;

static CLEANUP_ENGINE: tokio::sync::OnceCell<Arc<Mutex<Option<CleanupEngine>>>> =
    tokio::sync::OnceCell::const_new();

#[derive(Deserialize)]
pub struct CleanupFileRequest {
    path: String,
    rec_type: RecommendationType,
}

async fn get_cleanup_engine(db: &Database) -> Arc<Mutex<Option<CleanupEngine>>> {
    CLEANUP_ENGINE
        .get_or_init(async || {
            let quarantine_dir = directories::ProjectDirs::from("com", "spacepilot", "SpacePilot")
                .map(|dirs| dirs.data_dir().join("quarantine"))
                .unwrap_or_else(|| std::path::PathBuf::from("C:\\SpacePilot_Quarantine"));

            Arc::new(Mutex::new(Some(CleanupEngine::new(
                db.clone(),
                quarantine_dir,
            ))))
        })
        .await
        .clone()
}

#[command]
pub async fn cleanup_files(
    db: State<'_, Arc<Database>>,
    scan_session_id: i64,
    file_requests: Vec<CleanupFileRequest>,
    method: String,
) -> Result<CleanupOperation, String> {
    let engine_lock = get_cleanup_engine(db.inner()).await;
    let engine = engine_lock.lock().await;

    if let Some(engine) = engine.as_ref() {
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
    } else {
        Err("Cleanup engine not initialized".to_string())
    }
}

#[command]
pub async fn restore_from_quarantine(
    db: State<'_, Arc<Database>>,
    quarantine_id: i64,
) -> Result<(), String> {
    let engine_lock = get_cleanup_engine(db.inner()).await;
    let engine = engine_lock.lock().await;

    if let Some(engine) = engine.as_ref() {
        engine
            .restore_from_quarantine(quarantine_id)
            .await
            .map_err(|e| e.to_string())
    } else {
        Err("Cleanup engine not initialized".to_string())
    }
}

#[command]
pub async fn get_quarantine_size(db: State<'_, Arc<Database>>) -> Result<u64, String> {
    let engine_lock = get_cleanup_engine(db.inner()).await;
    let engine = engine_lock.lock().await;

    if let Some(engine) = engine.as_ref() {
        engine
            .get_quarantine_size()
            .await
            .map_err(|e| e.to_string())
    } else {
        Err("Cleanup engine not initialized".to_string())
    }
}

#[command]
pub async fn clear_quarantine(
    db: State<'_, Arc<Database>>,
    older_than_days: Option<i64>,
) -> Result<u32, String> {
    let engine_lock = get_cleanup_engine(db.inner()).await;
    let engine = engine_lock.lock().await;

    if let Some(engine) = engine.as_ref() {
        engine
            .clear_quarantine(older_than_days)
            .await
            .map_err(|e| e.to_string())
    } else {
        Err("Cleanup engine not initialized".to_string())
    }
}
