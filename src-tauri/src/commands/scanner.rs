use crate::models::*;
use crate::scanner::Scanner;
use crate::storage::Database;
use std::sync::Arc;
use tauri::{AppHandle, Emitter, State};
use tokio::sync::{mpsc, RwLock};

static SCANNER_STATE: tokio::sync::OnceCell<Arc<RwLock<Option<ScannerState>>>> =
    tokio::sync::OnceCell::const_new();

static LAST_PROGRESS: tokio::sync::OnceCell<Arc<RwLock<Option<ScanProgress>>>> =
    tokio::sync::OnceCell::const_new();

struct ScannerState {
    scanner: Arc<Scanner>,
}

async fn get_scanner_state() -> &'static Arc<RwLock<Option<ScannerState>>> {
    SCANNER_STATE
        .get_or_init(async || Arc::new(RwLock::new(None)))
        .await
}

async fn get_last_progress() -> &'static Arc<RwLock<Option<ScanProgress>>> {
    LAST_PROGRESS
        .get_or_init(async || Arc::new(RwLock::new(None)))
        .await
}

#[tauri::command]
pub async fn start_scan(
    app: AppHandle,
    db: State<'_, Arc<Database>>,
    drive_letters: Vec<String>,
    scan_type: Option<String>,
) -> Result<ScanSession, String> {
    let scan_type: ScanType = match scan_type.as_deref().map(str::trim) {
        Some(s) if s.eq_ignore_ascii_case("quick") => ScanType::Quick,
        Some(s) if s.eq_ignore_ascii_case("incremental") => ScanType::Incremental,
        _ => ScanType::Full,
    };

    let state_lock = get_scanner_state().await;

    {
        let state = state_lock.write().await;
        if state.is_some() {
            return Err("Scan already in progress".to_string());
        }
    }

    let started_at = chrono::Utc::now().timestamp();
    let session_id = db
        .create_scan_session(&ScanSession {
            id: None,
            drive_letters: drive_letters.clone(),
            started_at,
            completed_at: None,
            status: ScanSessionStatus::Running,
            total_files: 0,
            total_directories: 0,
            total_size: 0,
            error_count: 0,
            scan_type,
        })
        .await
        .map_err(|e| e.to_string())?;

    let return_session = ScanSession {
        id: Some(session_id),
        drive_letters: drive_letters.clone(),
        started_at,
        completed_at: None,
        status: ScanSessionStatus::Running,
        total_files: 0,
        total_directories: 0,
        total_size: 0,
        error_count: 0,
        scan_type,
    };

    let (progress_tx, mut progress_rx) = mpsc::unbounded_channel::<ScanProgress>();
    let (scanner, _scanner_cancel_tx) = Scanner::new(db.inner().clone(), progress_tx);
    let scanner = Arc::new(scanner);
    let scanner_state = scanner.clone();

    {
        let mut state = state_lock.write().await;
        *state = Some(ScannerState {
            scanner: scanner_state,
        });
    }

    let progress_app = app.clone();
    let last_progress_store = get_last_progress().await.clone();
    tokio::spawn(async move {
        while let Some(progress) = progress_rx.recv().await {
            *last_progress_store.write().await = Some(progress.clone());
            let _ = progress_app.emit("scan-progress", progress);
        }
    });

    let app_handle = app.clone();
    let db_clone = db.inner().clone();
    let drive_letters_clone = drive_letters.clone();
    let scan_type_clone = scan_type;

    let return_session_clone = return_session.clone();

    tokio::spawn(async move {
        let mut final_session = return_session_clone;

        // Cancellation is driven externally via cancel_scan() -> scanner.cancel(),
        // which sets is_cancelled; scan_drives observes it and returns early.
        let result = scanner
            .scan_drives(drive_letters_clone, session_id, scan_type_clone)
            .await;
        match result {
            Ok(session) => {
                final_session = session;
                let stage = if final_session.status == ScanSessionStatus::Cancelled {
                    ScanStage::Cancelled
                } else {
                    ScanStage::Completed
                };
                let total_drives = final_session.drive_letters.len() as u32;
                let elapsed_secs =
                    (chrono::Utc::now().timestamp() - final_session.started_at).max(0) as f64;
                let (files_per_second, bytes_per_second) = if elapsed_secs >= 0.25 {
                    (
                        Some(final_session.total_files as f64 / elapsed_secs),
                        Some(final_session.total_size as f64 / elapsed_secs),
                    )
                } else {
                    (None, None)
                };
                let _ = app_handle.emit(
                    "scan-progress",
                    ScanProgress {
                        stage,
                        current_path: String::new(),
                        files_scanned: final_session.total_files,
                        directories_scanned: final_session.total_directories,
                        total_size: final_session.total_size,
                        errors: final_session.error_count,
                        start_time: final_session.started_at,
                        estimated_time_remaining: None,
                        current_drive: None,
                        current_is_directory: None,
                        files_per_second,
                        bytes_per_second,
                        drives_completed: if final_session.status == ScanSessionStatus::Completed {
                            Some(total_drives)
                        } else {
                            None
                        },
                        total_drives: Some(total_drives),
                        files_hashed: None,
                        timestamp_ms: Some(chrono::Utc::now().timestamp_millis()),
                    },
                );
                if final_session.status == ScanSessionStatus::Cancelled {
                    let _ = app_handle.emit("scan-cancelled", ());
                } else {
                    let _ = app_handle.emit("scan-completed", final_session.clone());
                }
            }
            Err(e) => {
                final_session.status = ScanSessionStatus::Failed;
                final_session.completed_at = Some(chrono::Utc::now().timestamp());
                let _ = app_handle.emit("scan-error", e.to_string());
            }
        }

        let _ = db_clone.update_scan_session(&final_session).await;

        {
            let mut state = state_lock.write().await;
            *state = None;
        }
    });

    Ok(return_session)
}

#[tauri::command]
pub async fn cancel_scan() -> Result<(), String> {
    let state_lock = get_scanner_state().await;

    let mut state = state_lock.write().await;
    if let Some(scanner_state) = state.take() {
        scanner_state.scanner.cancel().await;
        Ok(())
    } else {
        Err("No scan in progress".to_string())
    }
}

#[tauri::command]
pub async fn get_scan_progress() -> Result<Option<ScanProgress>, String> {
    let last_progress = get_last_progress().await;
    Ok(last_progress.read().await.clone())
}
