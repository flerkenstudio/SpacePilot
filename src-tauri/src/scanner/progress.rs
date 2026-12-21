use crate::models::*;
use std::sync::Arc;
use tokio::sync::mpsc;
use tokio::time::{interval, Duration};

pub struct ProgressTracker {
    tx: mpsc::UnboundedSender<ScanProgress>,
    current_stage: Arc<tokio::sync::RwLock<ScanStage>>,
    current_path: Arc<tokio::sync::RwLock<String>>,
    files_scanned: Arc<tokio::sync::RwLock<u64>>,
    directories_scanned: Arc<tokio::sync::RwLock<u64>>,
    total_size: Arc<tokio::sync::RwLock<u64>>,
    errors: Arc<tokio::sync::RwLock<u64>>,
    start_time: Arc<tokio::sync::RwLock<i64>>,
}

impl ProgressTracker {
    pub fn new(tx: mpsc::UnboundedSender<ScanProgress>) -> Self {
        Self {
            tx,
            current_stage: Arc::new(tokio::sync::RwLock::new(ScanStage::Initializing)),
            current_path: Arc::new(tokio::sync::RwLock::new(String::new())),
            files_scanned: Arc::new(tokio::sync::RwLock::new(0)),
            directories_scanned: Arc::new(tokio::sync::RwLock::new(0)),
            total_size: Arc::new(tokio::sync::RwLock::new(0)),
            errors: Arc::new(tokio::sync::RwLock::new(0)),
            start_time: Arc::new(tokio::sync::RwLock::new(chrono::Utc::now().timestamp())),
        }
    }

    pub async fn start_periodic_updates(&self) {
        let mut interval = interval(Duration::from_millis(500));
        let tx = self.tx.clone();
        let current_stage = self.current_stage.clone();
        let current_path = self.current_path.clone();
        let files_scanned = self.files_scanned.clone();
        let directories_scanned = self.directories_scanned.clone();
        let total_size = self.total_size.clone();
        let errors = self.errors.clone();
        let start_time = self.start_time.clone();

        tokio::spawn(async move {
            loop {
                interval.tick().await;

                let stage = *current_stage.read().await;
                if matches!(
                    stage,
                    ScanStage::Completed | ScanStage::Cancelled | ScanStage::Failed
                ) {
                    let progress = ScanProgress {
                        stage,
                        current_path: current_path.read().await.clone(),
                        files_scanned: *files_scanned.read().await,
                        directories_scanned: *directories_scanned.read().await,
                        total_size: *total_size.read().await,
                        errors: *errors.read().await,
                        start_time: *start_time.read().await,
                        estimated_time_remaining: None,
                        current_drive: None,
                        current_is_directory: None,
                        files_per_second: None,
                        bytes_per_second: None,
                        drives_completed: None,
                        total_drives: None,
                        files_hashed: None,
                        timestamp_ms: Some(chrono::Utc::now().timestamp_millis()),
                    };
                    let _ = tx.send(progress);
                    break;
                }

                let progress = ScanProgress {
                    stage,
                    current_path: current_path.read().await.clone(),
                    files_scanned: *files_scanned.read().await,
                    directories_scanned: *directories_scanned.read().await,
                    total_size: *total_size.read().await,
                    errors: *errors.read().await,
                    start_time: *start_time.read().await,
                    estimated_time_remaining: None,
                    current_drive: None,
                    current_is_directory: None,
                    files_per_second: None,
                    bytes_per_second: None,
                    drives_completed: None,
                    total_drives: None,
                    files_hashed: None,
                    timestamp_ms: Some(chrono::Utc::now().timestamp_millis()),
                };

                if tx.send(progress).is_err() {
                    break;
                }
            }
        });
    }

    pub async fn set_stage(&self, stage: ScanStage) {
        *self.current_stage.write().await = stage;
    }

    pub async fn set_path(&self, path: String) {
        *self.current_path.write().await = path;
    }

    pub async fn increment_files(&self, count: u64) {
        *self.files_scanned.write().await += count;
    }

    pub async fn increment_dirs(&self, count: u64) {
        *self.directories_scanned.write().await += count;
    }

    pub async fn add_size(&self, size: u64) {
        *self.total_size.write().await += size;
    }

    pub async fn increment_errors(&self, count: u64) {
        *self.errors.write().await += count;
    }
}
