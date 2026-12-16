use crate::models::*;
use crate::storage::Database;
use std::sync::Arc;
use tauri::{command, State};

#[command]
pub async fn get_recommendations(
    db: State<'_, Arc<Database>>,
    scan_session_id: i64,
) -> Result<Vec<Recommendation>, String> {
    db.get_recommendations(scan_session_id)
        .await
        .map_err(|e| e.to_string())
}
