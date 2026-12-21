#![cfg(target_os = "windows")]
// Scanner Integration Tests
// Tests for the filesystem scanner

use spacepilot::models::*;
use spacepilot::scanner::Scanner;
use spacepilot::storage::{initialize_database_at, Database};
use std::sync::Arc;
use tempfile::tempdir;

async fn isolated_db() -> (tempfile::TempDir, Arc<Database>) {
    let dir = tempdir().expect("create temp dir");
    let pool = initialize_database_at(&dir.path().join("spacepilot.db"))
        .await
        .expect("Failed to initialize isolated database");
    (dir, Arc::new(Database::new(pool)))
}

#[tokio::test]
async fn test_scanner_creation() {
    let (_dir, db) = isolated_db().await;
    let (progress_tx, _progress_rx) = tokio::sync::mpsc::unbounded_channel();
    let (_scanner, _cancel_tx) = Scanner::new(db, progress_tx);
}

#[tokio::test]
async fn test_scan_drive_cancelled() {
    let (_dir, db) = isolated_db().await;
    let (progress_tx, _progress_rx) = tokio::sync::mpsc::unbounded_channel();
    let (scanner, _cancel_tx) = Scanner::new(db, progress_tx);

    scanner.cancel().await;

    let session = scanner
        .scan_drives(vec!["C".to_string()], 1, ScanType::Quick)
        .await
        .unwrap();
    assert_eq!(session.status, ScanSessionStatus::Cancelled);
}

#[tokio::test]
async fn test_scan_invalid_drive() {
    let (_dir, db) = isolated_db().await;
    let (progress_tx, _progress_rx) = tokio::sync::mpsc::unbounded_channel();
    let (scanner, _cancel_tx) = Scanner::new(db, progress_tx);

    // Scanning a non-existent drive should not panic.
    let result = scanner
        .scan_drives(vec!["Z".to_string()], 1, ScanType::Quick)
        .await;
    assert!(result.is_ok());
}

#[tokio::test]
async fn test_scan_cancellation_and_progress() {
    let (_dir, db) = isolated_db().await;
    let (progress_tx, mut progress_rx) = tokio::sync::mpsc::unbounded_channel();
    let (scanner, _cancel_tx) = Scanner::new(db, progress_tx);
    let scanner = Arc::new(scanner);
    let scanner_clone = scanner.clone();

    let scan_handle = tokio::spawn(async move {
        scanner_clone
            .scan_drives(vec!["C".to_string()], 1, ScanType::Quick)
            .await
    });

    // Wait for initial progress update, then cancel.
    let first = tokio::time::timeout(std::time::Duration::from_secs(5), progress_rx.recv())
        .await
        .expect("timed out waiting for progress");
    assert!(first.is_some());

    scanner.cancel().await;

    let result = scan_handle.await.unwrap().unwrap();
    assert!(matches!(
        result.status,
        ScanSessionStatus::Cancelled | ScanSessionStatus::Completed
    ));
}

#[tokio::test]
async fn test_scan_emits_real_stage_sequence_and_telemetry() {
    let (_dir, db) = isolated_db().await;
    let (progress_tx, mut progress_rx) = tokio::sync::mpsc::unbounded_channel();
    let (scanner, _cancel_tx) = Scanner::new(db, progress_tx);

    // Use a non-existent drive so test is fast, deterministic, and touches no user files.
    let session = scanner
        .scan_drives(vec!["Z".to_string()], 1, ScanType::Quick)
        .await
        .expect("scan_drives succeeds on missing drive");

    let mut events = Vec::new();
    while let Ok(ev) = progress_rx.try_recv() {
        events.push(ev);
    }

    let stages: Vec<ScanStage> = events.iter().map(|e| e.stage).collect();
    assert!(stages.contains(&ScanStage::Initializing));
    assert!(stages.contains(&ScanStage::Discovering));
    assert!(stages.contains(&ScanStage::Analyzing));
    assert!(stages.contains(&ScanStage::Saving));
    assert_eq!(stages.last().copied(), Some(ScanStage::Completed));
    assert_eq!(session.status, ScanSessionStatus::Completed);
    assert!(events.iter().all(|e| e.timestamp_ms.is_some()));
    assert_eq!(events[0].total_drives, Some(1));
}
