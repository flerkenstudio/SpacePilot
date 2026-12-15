use crate::models::*;
use crate::storage::Database;
use tauri::{command, State};

#[command]
pub async fn get_settings(
    db: State<'_, Arc<Database>>,
) -> Result<UserSettings, String> {
    db.get_user_settings().await.map_err(|e| e.to_string())
}

#[command]
pub async fn update_settings(
    db: State<'_, Arc<Database>>,
    settings: UserSettings,
) -> Result<(), String> {
    db.update_user_settings(&settings).await.map_err(|e| e.to_string())
}