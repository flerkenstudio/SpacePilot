mod models;
mod storage;
mod scanner;
mod analyzer;
mod safety;
mod cleanup;
mod commands;

use crate::commands::{
    drives, scanner, analyzer, recommendations, cleaner, history, settings
};
use crate::storage::initialize_database;
use std::sync::Arc;
use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_shell::init())
        .setup(|app| {
            let db = tauri::async_runtime::block_on(async {
                initialize_database().await.expect("Failed to initialize database")
            });
            
            app.manage(Arc::new(db));
            
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            drives::get_drives,
            drives::refresh_drive,
            drives::get_drive_info,
            scanner::start_scan,
            scanner::cancel_scan,
            scanner::get_scan_progress,
            analyzer::analyze_storage,
            analyzer::get_large_files,
            analyzer::find_duplicates,
            analyzer::generate_recommendations,
            analyzer::get_folder_tree,
            analyzer::get_extension_stats,
            recommendations::get_recommendations,
            cleaner::cleanup_files,
            cleaner::restore_from_quarantine,
            cleaner::get_quarantine_size,
            cleaner::clear_quarantine,
            history::get_scan_history,
            history::get_cleanup_history,
            history::get_quarantine_records,
            settings::get_settings,
            settings::update_settings,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}