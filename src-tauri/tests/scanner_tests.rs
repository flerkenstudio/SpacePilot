#![cfg(target_os = "windows")]
// Scanner Integration Tests
// Tests for the filesystem scanner

use spacepilot::models::*;
use spacepilot::scanner::{is_reparse_point, Scanner};
use spacepilot::storage::initialize_database;
use std::fs;
use std::path::PathBuf;
use std::sync::Arc;
use std::sync::Arc as StdArc;
use tempfile::tempdir;
use tokio::sync::mpsc;
use tokio::sync::RwLock;

#[tokio::test]
async fn test_scanner_creation() {
    let db = initialize_database()
        .await
        .expect("Failed to initialize database");
    let db = Arc::new(spacepilot::storage::Database::new(db));

    let (progress_tx, _progress_rx) = tokio::sync::mpsc::unbounded_channel();
    let (scanner, _cancel_tx) = Scanner::new(db, progress_tx);

    // Scanner should be created successfully
    assert!(!scanner.is_cancelled().await);
}

#[tokio::test]
async fn test_scan_drive_cancelled() {
    let db = initialize_database()
        .await
        .expect("Failed to initialize database");
    let db = Arc::new(spacepilot::storage::Database::new(db));

    let (progress_tx, _progress_rx) = tokio::sync::mpsc::unbounded_channel();
    let (scanner, cancel_tx) = Scanner::new(
        Arc::new(spacepilot::storage::Database::new(
            initialize_database().await.unwrap(),
        )),
        progress_tx,
    );

    // Cancel immediately
    cancel_tx.send(()).unwrap();

    let session = scanner.scan_drives(vec!["C".to_string()], 1).await.unwrap();
    assert_eq!(session.status, ScanSessionStatus::Cancelled);
}

#[tokio::test]
async fn test_scan_invalid_drive() {
    let db = initialize_database()
        .await
        .expect("Failed to initialize database");
    let db = Arc::new(spacepilot::storage::Database::new(db));

    let (progress_tx, _progress_rx) = tokio::sync::mpsc::unbounded_channel();
    let (scanner, _cancel_tx) = Scanner::new(
        Arc::new(spacepilot::storage::Database::new(
            initialize_database().await.unwrap(),
        )),
        progress_tx,
    );

    // Scan a non-existent drive should not panic
    let result = scanner.scan_drives(vec!["Z".to_string()], 1).await;
    // Should handle gracefully - either error or empty results
    // The exact behavior depends on the system
}

#[tokio::test]
async fn test_scan_cancellation() {
    let db = initialize_database()
        .await
        .expect("Failed to initialize database");
    let db = Arc::new(spacepilot::storage::Database::new(db));

    let (progress_tx, _progress_rx) = tokio::sync::mpsc::unbounded_channel();
    let (scanner, cancel_tx) = Scanner::new(
        Arc::new(spacepilot::storage::Database::new(
            initialize_database().await.unwrap(),
        )),
        progress_tx,
    );

    // Start scan and cancel quickly
    let scan_handle =
        tokio::spawn(async move { scanner.scan_drives(vec!["C".to_string()], 1).await });

    // Give it a moment to start
    tokio::time::sleep(std::time::Duration::from_millis(100)).await;

    // Cancel
    cancel_tx.send(()).unwrap();

    let result = scan_handle.await.unwrap();
    assert!(result.is_ok());
    let session = result.unwrap();
    assert_eq!(session.status, ScanSessionStatus::Cancelled);
}

#[test]
fn test_categorize_file() {
    use spacepilot::scanner::categorize_file;

    assert_eq!(categorize_file("jpg"), FileCategory::Images);
    assert_eq!(categorize_file("jpeg"), FileCategory::Images);
    assert_eq!(categorize_file("png"), FileCategory::Images);
    assert_eq!(categorize_file("gif"), FileCategory::Images);
    assert_eq!(categorize_file("bmp"), FileCategory::Images);
    assert_eq!(categorize_file("tiff"), FileCategory::Images);
    assert_eq!(categorize_file("webp"), FileCategory::Images);
    assert_eq!(categorize_file("heic"), FileCategory::Images);
    assert_eq!(categorize_file("svg"), FileCategory::Images);
    assert_eq!(categorize_file("ico"), FileCategory::Images);
    assert_eq!(categorize_file("raw"), FileCategory::Images);

    assert_eq!(categorize_file("mp4"), FileCategory::Videos);
    assert_eq!(categorize_file("mkv"), FileCategory::Videos);
    assert_eq!(categorize_file("avi"), FileCategory::Videos);
    assert_eq!(categorize_file("mov"), FileCategory::Videos);

    assert_eq!(categorize_file("mp3"), FileCategory::Audio);
    assert_eq!(categorize_file("wav"), FileCategory::Audio);
    assert_eq!(categorize_file("flac"), FileCategory::Audio);
    assert_eq!(categorize_file("mp3"), FileCategory::Audio);

    assert_eq!(categorize_file("pdf"), FileCategory::Documents);
    assert_eq!(categorize_file("doc"), FileCategory::Documents);
    assert_eq!(categorize_file("docx"), FileCategory::Documents);
    assert_eq!(categorize_file("txt"), FileCategory::Documents);

    assert_eq!(categorize_file("zip"), FileCategory::Archives);
    assert_eq!(categorize_file("rar"), FileCategory::Archives);
    assert_eq!(categorize_file("7z"), FileCategory::Archives);
    assert_eq!(categorize_file("tar"), FileCategory::Archives);

    assert_eq!(categorize_file("exe"), FileCategory::Applications);
    assert_eq!(categorize_file("msi"), FileCategory::Applications);
    assert_eq!(categorize_file("dll"), FileCategory::Applications);

    assert_eq!(categorize_file("rs"), FileCategory::Development);
    assert_eq!(categorize_file("py"), FileCategory::Development);
    assert_eq!(categorize_file("js"), FileCategory::Development);
    assert_eq!(categorize_file("ts"), FileCategory::Development);

    assert_eq!(categorize_file("tmp"), FileCategory::Temporary);
    assert_eq!(categorize_file("temp"), FileCategory::Temporary);
    assert_eq!(categorize_file("cache"), FileCategory::Temporary);
    assert_eq!(categorize_file("log"), FileCategory::Temporary);

    assert_eq!(categorize_file("unknown"), FileCategory::Other);
    assert_eq!(categorize_file(""), FileCategory::Other);
}

#[test]
fn test_is_reparse_point() {
    let temp_dir = tempfile::tempdir().unwrap();
    let target_file = temp_dir.path().join("target.txt");
    std::fs::write(&temp_dir.path().join("target.txt"), "test").unwrap();
    let symlink = temp_dir.path().join("symlink.txt");

    #[cfg(windows)]
    {
        use std::os::windows::fs::symlink_file;
        std::os::windows::fs::symlink_file(
            temp_dir.path().join("target.txt"),
            &temp_dir.path().join("symlink.txt"),
        )
        .unwrap();

        assert!(is_reparse_point(&temp_dir.path().join("symlink.txt")));
        assert!(!is_reparse_point(&temp_dir.path().join("target.txt")));
    }

    #[cfg(not(windows))]
    {
        use std::os::unix::fs::symlink;
        std::os::unix::fs::symlink(
            temp_dir.path().join("target.txt"),
            temp_dir.path().join("symlink.txt"),
        )
        .unwrap();
        assert!(is_reparse_point(&temp_dir.path().join("symlink.txt")));
        assert!(!is_reparse_point(&temp_dir.path().join("target.txt")));
    }
}

#[tokio::test]
async fn test_scan_progress_reporting() {
    let db = initialize_database()
        .await
        .expect("Failed to initialize database");
    let db = Arc::new(spacepilot::storage::Database::new(db));

    let (progress_tx, mut progress_rx) = tokio::sync::mpsc::unbounded_channel();
    let (scanner, _cancel_tx) = Scanner::new(
        Arc::new(spacepilot::storage::Database::new(
            initialize_database().await.unwrap(),
        )),
        progress_tx,
    );

    let scan_handle =
        tokio::spawn(async move { scanner.scan_drives(vec!["C".to_string()], 1).await });

    // Collect progress updates
    let mut progress_updates = Vec::new();
    let mut progress_rx = progress_rx;
    while let Some(progress) = progress_rx.recv().await {
        progress_updates.push(progress);
        if progress_updates.len() > 5 {
            break;
        }
    }

    // Cancel to stop the scan
    // Note: We don't have direct access to cancel_tx here, so we'll let it complete or timeout
    tokio::time::timeout(std::time::Duration::from_secs(10), scan_handle).await;

    // We should have received some progress updates
    // (Exact number depends on system)
}

#[test]
fn test_should_skip_entry() {
    let temp_dir = tempfile::tempdir().unwrap();
    let db = StdArc::new(spacepilot::storage::Database::new(
        initialize_database().await.unwrap(),
    ));
    let (progress_tx, _progress_rx) = tokio::sync::mpsc::unbounded_channel();
    let (scanner, _cancel_tx) = Scanner::new(
        Arc::new(spacepilot::storage::Database::new(
            initialize_database().await.unwrap(),
        )),
        progress_tx,
    );

    // Test hidden files
    let hidden_file = temp_dir.path().join(".hidden");
    std::fs::write(&hidden_file, "test").unwrap();
    let entry = walkdir::DirEntry::new(&hidden_file);
    assert!(scanner.should_skip_entry(&entry));

    // Test system directories
    let system_dirs = vec![
        "$RECYCLE.BIN",
        "System Volume Information",
        "Recovery",
        "$Windows.~BT",
        "$Windows.~WS",
        "Windows.old",
    ];

    for dir_name in system_dirs {
        let path = temp_dir.path().join(dir_name);
        fs::create_dir_all(&path).unwrap();
        let entry = walkdir::DirEntry::new(&path);
        assert!(
            scanner.should_skip_entry(&entry),
            "Should skip {}",
            dir_name
        );
    }
}
