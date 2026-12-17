pub mod analyzer;
pub mod cleanup;
pub mod commands;
pub mod models;
pub mod safety;
pub mod scanner;
pub mod storage;

use crate::commands::{
    analyzer as cmd_analyzer, cleaner, drives, history, recommendations, scanner as cmd_scanner,
    settings,
};
use crate::storage::{initialize_database, Database};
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
                initialize_database()
                    .await
                    .expect("Failed to initialize database")
            });

            app.manage(Arc::new(Database::new(db)));

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            drives::get_drives,
            drives::refresh_drive,
            drives::get_drive_info,
            cmd_scanner::start_scan,
            cmd_scanner::cancel_scan,
            cmd_scanner::get_scan_progress,
            cmd_analyzer::analyze_storage,
            cmd_analyzer::get_large_files,
            cmd_analyzer::find_duplicates,
            cmd_analyzer::generate_recommendations,
            cmd_analyzer::get_folder_tree,
            cmd_analyzer::get_extension_stats,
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
            settings::vacuum_database,
            settings::reindex_database,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
