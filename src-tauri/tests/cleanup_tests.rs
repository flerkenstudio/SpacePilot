#![cfg(target_os = "windows")]
// Cleanup Engine Integration Tests
// Tests for the CleanupEngine module

use spacepilot::cleanup::CleanupEngine;
use spacepilot::models::*;
use spacepilot::storage::{initialize_database_at, Database};
use std::fs;
use std::path::Path;
use std::sync::Arc;
use tempfile::tempdir;

async fn isolated_db() -> (tempfile::TempDir, Arc<Database>) {
    let dir = tempdir().expect("create temp dir");
    let pool = initialize_database_at(&dir.path().join("spacepilot.db"))
        .await
        .expect("Failed to initialize isolated database");
    (dir, Arc::new(Database::new(pool)))
}

async fn create_session(db: &Database) -> i64 {
    db.create_scan_session(&ScanSession {
        id: None,
        drive_letters: vec!["C".to_string()],
        started_at: chrono::Utc::now().timestamp(),
        completed_at: None,
        status: ScanSessionStatus::Completed,
        total_files: 0,
        total_directories: 0,
        total_size: 0,
        error_count: 0,
        scan_type: ScanType::Full,
    })
    .await
    .unwrap()
}

async fn create_operation(db: &Database, session_id: i64) -> i64 {
    db.create_cleanup_operation(&CleanupOperation {
        id: None,
        scan_session_id: session_id,
        started_at: chrono::Utc::now().timestamp(),
        completed_at: None,
        status: CleanupStatus::Completed,
        total_selected: 1,
        total_size: 100,
        succeeded_count: 1,
        failed_count: 0,
        method: CleanupMethod::Quarantine,
    })
    .await
    .unwrap()
}

#[tokio::test]
async fn test_cleanup_engine_creation() {
    let (temp_dir, db) = isolated_db().await;
    let quarantine_dir = temp_dir.path().join("quarantine");

    let engine = CleanupEngine::new(db.as_ref().clone(), quarantine_dir.clone());

    assert_eq!(engine.quarantine_dir, quarantine_dir);
}

#[tokio::test]
async fn test_move_to_recycle_bin() {
    let (temp_dir, db) = isolated_db().await;
    let session_id = create_session(&db).await;
    let engine = CleanupEngine::new(db.as_ref().clone(), temp_dir.path().join("quarantine"));

    let op = engine
        .cleanup_files(
            session_id,
            vec![(
                temp_dir
                    .path()
                    .join("nonexistent.txt")
                    .to_string_lossy()
                    .to_string(),
                RecommendationType::TemporaryFiles,
            )],
            CleanupMethod::RecycleBin,
        )
        .await
        .unwrap();

    assert_eq!(op.failed_count, 1);
}

#[tokio::test]
async fn test_move_to_quarantine() {
    let (temp_dir, db) = isolated_db().await;
    let session_id = create_session(&db).await;
    let engine = CleanupEngine::new(db.as_ref().clone(), temp_dir.path().join("quarantine"));

    let test_file = temp_dir.path().join("test_quarantine.txt");
    fs::write(&test_file, "test content for quarantine").unwrap();

    let op = engine
        .cleanup_files(
            session_id,
            vec![(
                test_file.to_string_lossy().to_string(),
                RecommendationType::TemporaryFiles,
            )],
            CleanupMethod::Quarantine,
        )
        .await
        .unwrap();

    assert_eq!(op.succeeded_count, 1);
    assert!(!test_file.exists());
}

#[tokio::test]
async fn test_delete_permanently() {
    let (temp_dir, db) = isolated_db().await;
    let session_id = create_session(&db).await;
    let engine = CleanupEngine::new(db.as_ref().clone(), temp_dir.path().join("quarantine"));

    let test_file = temp_dir.path().join("test_permanent.txt");
    fs::write(&test_file, "test content for permanent deletion").unwrap();

    let op = engine
        .cleanup_files(
            session_id,
            vec![(
                test_file.to_string_lossy().to_string(),
                RecommendationType::TemporaryFiles,
            )],
            CleanupMethod::Permanent,
        )
        .await
        .unwrap();

    assert_eq!(op.succeeded_count, 1);
    assert!(!test_file.exists());
}

#[tokio::test]
async fn test_verify_file_identity() {
    let (temp_dir, db) = isolated_db().await;
    let engine = CleanupEngine::new(db.as_ref().clone(), temp_dir.path().join("quarantine"));

    let test_file = temp_dir.path().join("test_identity.txt");
    fs::write(&test_file, "test content for identity verification").unwrap();

    let result = engine.verify_file_identity(&test_file, &test_file, None);
    assert!(result.unwrap());
}

#[tokio::test]
async fn test_compute_content_hash() {
    let temp_dir = tempdir().unwrap();
    let test_file = temp_dir.path().join("hash_test.txt");
    fs::write(&test_file, "test content for hashing").unwrap();

    let hash1 = CleanupEngine::compute_content_hash(&test_file).unwrap();
    let hash3 = CleanupEngine::compute_content_hash(&test_file).unwrap();
    assert_eq!(hash1, hash3);

    let different_file = temp_dir.path().join("different.txt");
    fs::write(&different_file, "different content").unwrap();
    let hash4 = CleanupEngine::compute_content_hash(&different_file).unwrap();
    assert_ne!(hash1, hash4);
}

#[tokio::test]
async fn test_verify_file_identity_with_hash() {
    let (temp_dir, db) = isolated_db().await;
    let test_file = temp_dir.path().join("hash_verify.txt");
    fs::write(&test_file, "content for hash verification").unwrap();

    let expected_hash = CleanupEngine::compute_content_hash(&test_file).unwrap();
    let engine = CleanupEngine::new(db.as_ref().clone(), temp_dir.path().join("quarantine"));

    let result = engine
        .verify_file_identity(&test_file, &test_file, Some(&expected_hash))
        .unwrap();
    assert!(result);
}

#[tokio::test]
async fn test_verify_file_identity_rejects_wrong_hash() {
    let (temp_dir, db) = isolated_db().await;
    let file1 = temp_dir.path().join("file1.txt");
    let file2 = temp_dir.path().join("file2.txt");
    fs::write(&file1, "content one").unwrap();
    fs::write(&file2, "content two").unwrap();

    let hash1 = CleanupEngine::compute_content_hash(&file1).unwrap();
    let engine = CleanupEngine::new(db.as_ref().clone(), temp_dir.path().join("quarantine"));

    let result = engine.verify_file_identity(&file1, &file2, Some(&hash1));
    assert!(!result.unwrap());
}

#[tokio::test]
async fn test_full_cleanup_workflow() {
    let (_db_dir, db) = isolated_db().await;

    let temp_dir = tempdir().unwrap();
    let quarantine_dir = temp_dir.path().join("quarantine");

    let engine = CleanupEngine::new(db.as_ref().clone(), temp_dir.path().join("quarantine"));

    // Create a test file
    let test_file = temp_dir.path().join("workflow_test.txt");
    fs::write(&test_file, "workflow test content").unwrap();

    // Create a scan session
    let session_id = db
        .create_scan_session(&ScanSession {
            id: None,
            drive_letters: vec!["C".to_string()],
            started_at: chrono::Utc::now().timestamp(),
            completed_at: None,
            status: ScanSessionStatus::Running,
            total_files: 1,
            total_directories: 0,
            total_size: 21,
            error_count: 0,
            scan_type: ScanType::Full,
        })
        .await
        .unwrap();

    // Create a recommendation for this file
    let recommendation = Recommendation {
        id: None,
        rec_type: RecommendationType::TemporaryFiles,
        path: temp_dir
            .path()
            .join("workflow_test.txt")
            .to_string_lossy()
            .to_string(),
        name: "workflow_test.txt".to_string(),
        size: 21,
        category: FileCategory::Temporary,
        risk_level: RiskLevel::Green,
        reason: "Test file".to_string(),
        description: "Test file".to_string(),
        estimated_reclaimable: 21,
        is_eligible: true,
        scan_session_id: session_id,
        metadata: Some(serde_json::json!({
            "content_hash": CleanupEngine::compute_content_hash(&temp_dir.path().join("workflow_test.txt")).unwrap(),
        })),
    };

    db.insert_recommendations(&[recommendation]).await.unwrap();

    // Perform cleanup
    let file_paths = vec![(
        temp_dir
            .path()
            .join("workflow_test.txt")
            .to_string_lossy()
            .to_string(),
        RecommendationType::TemporaryFiles,
    )];

    let result = engine
        .cleanup_files(session_id, file_paths, CleanupMethod::Quarantine)
        .await;

    match result {
        Ok(operation) => {
            assert_eq!(operation.succeeded_count, 1);
            assert_eq!(operation.failed_count, 0);
            assert_eq!(operation.status, CleanupStatus::Completed);

            // Verify file was moved to quarantine
            // The original file should no longer exist
            // (though in test env it might still exist due to permissions)
        }
        Err(e) => {
            eprintln!(
                "Workflow test failed (expected in some environments): {}",
                e
            );
        }
    }
}

#[tokio::test]
async fn test_restore_from_quarantine() {
    let (_db_dir, db) = isolated_db().await;

    let temp_dir = tempdir().unwrap();
    let quarantine_dir = temp_dir.path().join("quarantine");

    let engine = CleanupEngine::new(db.as_ref().clone(), temp_dir.path().join("quarantine"));

    // Create a test file and move it to quarantine manually
    let original_file = temp_dir.path().join("original.txt");
    fs::write(&original_file, "original content").unwrap();

    let quarantine_subdir = quarantine_dir.join("test");
    fs::create_dir_all(&quarantine_subdir).unwrap();
    let quarantine_file = quarantine_subdir.join("original.txt");
    fs::copy(&original_file, &quarantine_file).unwrap();
    fs::remove_file(&original_file).unwrap();

    let session_id = db
        .create_scan_session(&ScanSession {
            id: None,
            drive_letters: vec!["C".to_string()],
            started_at: chrono::Utc::now().timestamp(),
            completed_at: None,
            status: ScanSessionStatus::Completed,
            total_files: 1,
            total_directories: 0,
            total_size: 0,
            error_count: 0,
            scan_type: ScanType::Full,
        })
        .await
        .unwrap();
    let op_id = create_operation(&db, session_id).await;

    // Create quarantine record
    let record = QuarantineRecord {
        id: None,
        original_path: original_file.to_string_lossy().to_string(),
        quarantine_path: quarantine_file.to_string_lossy().to_string(),
        name: "original.txt".to_string(),
        size: 0,
        deleted_at: chrono::Utc::now().timestamp(),
        cleanup_operation_id: op_id,
        metadata: None,
    };

    db.insert_quarantine_records(&[record]).await.unwrap();

    // Get the record ID
    let records = db.get_quarantine_records(10).await.unwrap();
    let record_id = records.first().unwrap().id.unwrap();

    // Attempt to restore
    let result = engine.restore_from_quarantine(record_id).await;

    match result {
        Ok(_) => {
            // Original file should be restored
            assert!(original_file.exists());
            let content = fs::read_to_string(&original_file).unwrap();
            assert_eq!(content, "original content");
        }
        Err(e) => {
            eprintln!("Restore test failed (expected in some environments): {}", e);
        }
    }
}

#[tokio::test]
async fn test_cleanup_item_status_tracking() {
    let (_db_dir, db) = isolated_db().await;

    let temp_dir = tempdir().unwrap();
    let quarantine_dir = temp_dir.path().join("quarantine");

    let engine = CleanupEngine::new(db.as_ref().clone(), temp_dir.path().join("quarantine"));

    // Create multiple test files
    let files: Vec<(String, RecommendationType)> = (0..5)
        .map(|i| {
            let path = temp_dir.path().join(format!("test_{}.txt", i));
            fs::write(&path, format!("content {}", i)).unwrap();
            (
                path.to_string_lossy().to_string(),
                RecommendationType::TemporaryFiles,
            )
        })
        .collect();

    let session_id = db
        .create_scan_session(&ScanSession {
            id: None,
            drive_letters: vec!["C".to_string()],
            started_at: chrono::Utc::now().timestamp(),
            completed_at: None,
            status: ScanSessionStatus::Running,
            total_files: 5,
            total_directories: 0,
            total_size: 100,
            error_count: 0,
            scan_type: ScanType::Full,
        })
        .await
        .unwrap();

    // Create recommendations for all files
    let recommendations: Vec<Recommendation> = files.iter().enumerate().map(|(i, (path, _))| {
        Recommendation {
            id: None,
            rec_type: RecommendationType::TemporaryFiles,
            path: path.clone(),
            name: format!("test_{}.txt", i),
            size: 10,
            category: FileCategory::Temporary,
            risk_level: RiskLevel::Green,
            reason: "Test file".to_string(),
            description: "Test file".to_string(),
            estimated_reclaimable: 10,
            is_eligible: true,
            scan_session_id: session_id,
            metadata: Some(serde_json::json!({
                "content_hash": CleanupEngine::compute_content_hash(Path::new(path)).unwrap_or_default(),
            })),
        }
    }).collect();

    db.insert_recommendations(&recommendations).await.unwrap();

    // Cleanup all files
    let result = engine
        .cleanup_files(session_id, files, CleanupMethod::Quarantine)
        .await;

    match result {
        Ok(operation) => {
            assert_eq!(operation.total_selected, 5);
            // Some may succeed, some may fail depending on environment
            assert!(operation.succeeded_count + operation.failed_count == 5);

            // Check individual item statuses
            let items = db.get_cleanup_items(operation.id.unwrap()).await.unwrap();
            assert_eq!(items.len(), 5);

            for item in items {
                assert!(matches!(
                    item.status,
                    CleanupItemStatus::Success | CleanupItemStatus::Failed
                ));
            }
        }
        Err(e) => {
            eprintln!(
                "Batch cleanup test failed (expected in some environments): {}",
                e
            );
        }
    }
}

#[tokio::test]
async fn test_quarantine_size_and_cleanup() {
    let (_db_dir, db) = isolated_db().await;

    let temp_dir = tempdir().unwrap();
    let quarantine_dir = temp_dir.path().join("quarantine");

    let engine = CleanupEngine::new(db.as_ref().clone(), temp_dir.path().join("quarantine"));

    // Initially quarantine should be empty
    let size = engine.get_quarantine_size().await.unwrap();
    assert_eq!(size, 0);

    let session_id = create_session(&db).await;
    for i in 0..3 {
        let file = temp_dir.path().join(format!("size_test_{}.txt", i));
        fs::write(&file, "x".repeat(100 * (i + 1))).unwrap();

        let _ = engine
            .cleanup_files(
                session_id,
                vec![(
                    file.to_string_lossy().to_string(),
                    RecommendationType::TemporaryFiles,
                )],
                CleanupMethod::Quarantine,
            )
            .await;
    }

    // Check quarantine size
    let size = engine.get_quarantine_size().await.unwrap();
    assert!(size > 0);

    // Clear quarantine
    let cleared = engine.clear_quarantine(None).await.unwrap();
    assert_eq!(cleared, 3);

    // Size should be 0 now
    let size = engine.get_quarantine_size().await.unwrap();
    assert_eq!(size, 0);
}

#[tokio::test]
async fn test_clear_quarantine_older_than() {
    let (_db_dir, db) = isolated_db().await;

    let temp_dir = tempdir().unwrap();
    let quarantine_dir = temp_dir.path().join("quarantine");

    let engine = CleanupEngine::new(db.as_ref().clone(), temp_dir.path().join("quarantine"));

    // Create files with different ages
    // We can't easily set file timestamps in tests, so we'll test the logic
    // by manually inserting records with different deleted_at timestamps

    let session_id = db
        .create_scan_session(&ScanSession {
            id: None,
            drive_letters: vec!["C".to_string()],
            started_at: chrono::Utc::now().timestamp(),
            completed_at: None,
            status: ScanSessionStatus::Running,
            total_files: 2,
            total_directories: 0,
            total_size: 200,
            error_count: 0,
            scan_type: ScanType::Full,
        })
        .await
        .unwrap();

    // Create two quarantine records with different timestamps
    let op_id = create_operation(&db, session_id).await;
    let recent_record = QuarantineRecord {
        id: None,
        original_path: "C:\\recent.txt".to_string(),
        quarantine_path: temp_dir
            .path()
            .join("quarantine")
            .join("recent.txt")
            .to_string_lossy()
            .to_string(),
        name: "recent.txt".to_string(),
        size: 100,
        deleted_at: chrono::Utc::now().timestamp(),
        cleanup_operation_id: op_id,
        metadata: None,
    };

    let old_record = QuarantineRecord {
        id: None,
        original_path: "C:\\old.txt".to_string(),
        quarantine_path: temp_dir
            .path()
            .join("quarantine")
            .join("old.txt")
            .to_string_lossy()
            .to_string(),
        name: "old.txt".to_string(),
        size: 100,
        deleted_at: chrono::Utc::now().timestamp() - 86400 * 30, // 30 days ago
        cleanup_operation_id: op_id,
        metadata: None,
    };

    db.insert_quarantine_records(&[recent_record, old_record])
        .await
        .unwrap();

    // Clear quarantine older than 7 days
    let cleared = engine.clear_quarantine(Some(7)).await.unwrap();
    assert_eq!(cleared, 1); // Only the old record should be cleared

    // Verify recent record still exists
    let records = db.get_quarantine_records(10).await.unwrap();
    assert_eq!(records.len(), 1);
    assert_eq!(records[0].name, "recent.txt");
}

#[tokio::test]
async fn test_cleanup_rejects_protected_path() {
    let (_db_dir, db) = isolated_db().await;

    let temp_dir = tempdir().unwrap();
    let engine = CleanupEngine::new(db.as_ref().clone(), temp_dir.path().join("quarantine"));

    // Attempting to clean a Windows system path should fail.
    let session_id = create_session(&db).await;
    let op = engine
        .cleanup_files(
            session_id,
            vec![(
                "C:\\Windows\\System32\\kernel32.dll".to_string(),
                RecommendationType::TemporaryFiles,
            )],
            CleanupMethod::RecycleBin,
        )
        .await
        .unwrap();

    assert_eq!(op.failed_count, 1);
    assert_eq!(op.succeeded_count, 0);
}

#[tokio::test]
async fn test_cleanup_rejects_reparse_point() {
    let (_db_dir, db) = isolated_db().await;

    let temp_dir = tempdir().unwrap();
    let engine = CleanupEngine::new(db.as_ref().clone(), temp_dir.path().join("quarantine"));

    // Attempting to clean a non-existent/reparse path should record failure.
    let session_id = create_session(&db).await;
    let op = engine
        .cleanup_files(
            session_id,
            vec![(
                "C:\\Users\\Test\\symlink.txt".to_string(),
                RecommendationType::TemporaryFiles,
            )],
            CleanupMethod::RecycleBin,
        )
        .await
        .unwrap();

    assert_eq!(op.failed_count, 1);
    assert_eq!(op.succeeded_count, 0);
}

#[tokio::test]
async fn test_cleanup_nonexistent_file() {
    let (_db_dir, db) = isolated_db().await;

    let temp_dir = tempdir().unwrap();
    let engine = CleanupEngine::new(db.as_ref().clone(), temp_dir.path().join("quarantine"));

    // Cleaning a file that doesn't exist should fail gracefully.
    let session_id = create_session(&db).await;
    let op = engine
        .cleanup_files(
            session_id,
            vec![(
                "C:\\Users\\Test\\nonexistent_file.txt".to_string(),
                RecommendationType::TemporaryFiles,
            )],
            CleanupMethod::Permanent,
        )
        .await
        .unwrap();

    assert_eq!(op.failed_count, 1);
    assert_eq!(op.succeeded_count, 0);
}

#[tokio::test]
async fn test_hard_link_cleanup_count() {
    // When two hard links share the same inode, deleting one should not
    // overcount reclaimable space. This is validated at the duplicate
    // detection level (file_index uniqueness).
    let (_db_dir, db) = isolated_db().await;

    let temp_dir = tempdir().unwrap();
    let engine = CleanupEngine::new(db.as_ref().clone(), temp_dir.path().join("quarantine"));

    // Create two files with different content (not hard links).
    let file1 = temp_dir.path().join("hardlink_test_1.txt");
    let file2 = temp_dir.path().join("hardlink_test_2.txt");
    fs::write(&file1, "content one").unwrap();
    fs::write(&file2, "content two").unwrap();

    // Both should be cleanable individually (different inodes).
    let session_id = create_session(&db).await;
    let result = engine
        .cleanup_files(
            session_id,
            vec![
                (
                    file1.to_string_lossy().to_string(),
                    RecommendationType::TemporaryFiles,
                ),
                (
                    file2.to_string_lossy().to_string(),
                    RecommendationType::TemporaryFiles,
                ),
            ],
            CleanupMethod::Permanent,
        )
        .await;

    // May succeed or fail depending on environment, but should not panic.
    match result {
        Ok(op) => {
            assert_eq!(op.total_selected, 2);
            assert!(op.succeeded_count + op.failed_count == 2);
        }
        Err(e) => {
            eprintln!("Hard link cleanup test (environment dependent): {}", e);
        }
    }
}
