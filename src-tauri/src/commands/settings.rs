use crate::models::*;
use crate::storage::Database;
use std::sync::Arc;
use tauri::{command, State};

#[command]
pub async fn get_settings(db: State<'_, Arc<Database>>) -> Result<UserSettings, String> {
    db.get_user_settings().await.map_err(|e| e.to_string())
}

#[command]
pub async fn update_settings(
    db: State<'_, Arc<Database>>,
    settings: UserSettings,
) -> Result<(), String> {
    db.update_user_settings(&settings)
        .await
        .map_err(|e| e.to_string())
}

#[command]
pub async fn vacuum_database(db: State<'_, Arc<Database>>) -> Result<(), String> {
    db.vacuum_database().await.map_err(|e| e.to_string())
}

#[command]
pub async fn reindex_database(db: State<'_, Arc<Database>>) -> Result<(), String> {
    db.reindex_database().await.map_err(|e| e.to_string())
}
