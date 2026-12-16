use crate::models::*;
use crate::storage::Database;
use std::sync::Arc;
use tauri::{command, State};

#[command]
pub async fn get_scan_history(
    db: State<'_, Arc<Database>>,
    limit: i64,
) -> Result<Vec<ScanSession>, String> {
    db.get_scan_sessions(limit).await.map_err(|e| e.to_string())
}

#[command]
pub async fn get_cleanup_history(
    db: State<'_, Arc<Database>>,
    limit: i64,
) -> Result<Vec<CleanupOperation>, String> {
    db.get_cleanup_history(limit)
        .await
        .map_err(|e| e.to_string())
}

#[command]
pub async fn get_quarantine_records(
    db: State<'_, Arc<Database>>,
    limit: i64,
) -> Result<Vec<QuarantineRecord>, String> {
    db.get_quarantine_records(limit)
        .await
        .map_err(|e| e.to_string())
}
