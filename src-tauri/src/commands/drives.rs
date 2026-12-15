use crate::models::*;
use crate::scanner::drive::*;
use tauri::command;

#[command]
pub async fn get_drives() -> Result<Vec<Drive>, String> {
    get_drives().map_err(|e| e.to_string())
}

#[command]
pub async fn refresh_drive(letter: String) -> Result<Drive, String> {
    refresh_drive(&letter).map_err(|e| e.to_string())
}

#[command]
pub async fn get_drive_info(letter: String) -> Result<Drive, String> {
    get_drive_info(&letter).map_err(|e| e.to_string())
}