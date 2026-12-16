use crate::models::*;
use crate::scanner::drive as drive_module;
use tauri::command;

#[command]
pub async fn get_drives() -> Result<Vec<Drive>, String> {
    drive_module::get_drives().map_err(|e| e.to_string())
}

#[command]
pub async fn refresh_drive(letter: String) -> Result<Drive, String> {
    drive_module::refresh_drive(&letter).map_err(|e| e.to_string())
}

#[command]
pub async fn get_drive_info(letter: String) -> Result<Drive, String> {
    drive_module::get_drive_info(&letter).map_err(|e| e.to_string())
}
