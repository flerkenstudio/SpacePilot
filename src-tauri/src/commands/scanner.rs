use crate::models::*;
use crate::scanner::{Scanner, ProgressTracker};
use crate::storage::Database;
use std::sync::Arc;
use tauri::{AppHandle, Emitter, State};
use tokio::sync::mpsc;

static SCANNER_STATE: tokio::sync::OnceCell<Arc<tokio::sync::RwLock<Option<ScannerState>>>> = tokio::sync::OnceCell::const_new();

struct ScannerState {
    cancel_tx: mpsc::UnboundedSender<()>,
    progress_tx: mpsc::UnboundedSender<ScanProgress>,
}

async fn get_scanner_state() -> &'static Arc<tokio::sync::RwLock<Option<ScannerState>>> {
    SCANNER_STATE.get_or_init(|| Arc::new(tokio::sync::RwLock::new(None))).await
}

#[tauri::command]
pub async fn start_scan(
    app: AppHandle,
    db: State<'_, Arc<Database>>,
    drive_letters: Vec<String>,
) -> Result<ScanSession, String> {
    let state_lock = get_scanner_state().await;
    
    {
        let mut state = state_lock.write().await;
        if state.is_some() {
            return Err("Scan already in progress".to_string());
        }
    }
    
    let session = db.create_scan_session(&ScanSession {
        id: None,
        drive_letters: drive_letters.clone(),
        started_at: chrono::Utc::now().timestamp(),
        completed_at: None,
        status: ScanSessionStatus::Running,
        total_files: 0,
        total_directories: 0,
        total_size: 0,
        error_count: 0,
    }).await.map_err(|e| e.to_string())?;
    
    let (progress_tx, mut progress_rx) = mpsc::unbounded_channel::<ScanProgress>();
    let (cancel_tx, cancel_rx) = mpsc::unbounded_channel::<()>();
    
    let scanner = Scanner::new(db.inner().clone(), progress_tx);
    let session_id = session;
    
    {
        let mut state = state_lock.write().await;
        *state = Some(ScannerState { cancel_tx, progress_tx });
    }
    
    let app_handle = app.clone();
    let db_clone = db.inner().clone();
    let drive_letters_clone = drive_letters.clone();
    
    tokio::spawn(async move {
        let mut final_session = ScanSession {
            id: Some(session_id),
            drive_letters: drive_letters_clone,
            started_at: chrono::Utc::now().timestamp(),
            completed_at: None,
            status: ScanSessionStatus::Running,
            total_files: 0,
            total_directories: 0,
            total_size: 0,
            error_count: 0,
        };
        
        let progress_tracker = ProgressTracker::new(progress_tx.clone());
        progress_tracker.start_periodic_updates().await;
        
        let mut cancel_rx = cancel_rx;
        
        tokio::select! {
            result = scanner.scan_drives(drive_letters_clone, session_id) => {
                match result {
                    Ok(session) => {
                        final_session = session;
                        let _ = app_handle.emit("scan-progress", ScanProgress {
                            stage: ScanStage::Completed,
                            current_path: String::new(),
                            files_scanned: final_session.total_files,
                            directories_scanned: final_session.total_directories,
                            total_size: final_session.total_size,
                            errors: final_session.error_count,
                            start_time: final_session.started_at,
                            estimated_time_remaining: None,
                        });
                        let _ = app_handle.emit("scan-completed", final_session.clone());
                    }
                    Err(e) => {
                        final_session.status = ScanSessionStatus::Failed;
                        final_session.completed_at = Some(chrono::Utc::now().timestamp());
                        let _ = app_handle.emit("scan-error", e.to_string());
                    }
                }
            }
            _ = cancel_rx.recv() => {
                final_session.status = ScanSessionStatus::Cancelled;
                final_session.completed_at = Some(chrono::Utc::now().timestamp());
                let _ = app_handle.emit("scan-cancelled", ());
            }
        }
        
        let _ = db_clone.update_scan_session(&final_session).await;
        
        {
            let mut state = state_lock.write().await;
            *state = None;
        }
    });
    
    Ok(final_session)
}

#[tauri::command]
pub async fn cancel_scan() -> Result<(), String> {
    let state_lock = get_scanner_state().await;
    
    let mut state = state_lock.write().await;
    if let Some(scanner_state) = state.take() {
        let _ = scanner_state.cancel_tx.send(());
        Ok(())
    } else {
        Err("No scan in progress".to_string())
    }
}

#[tauri::command]
pub async fn get_scan_progress() -> Result<Option<ScanProgress>, String> {
    Ok(None)
}