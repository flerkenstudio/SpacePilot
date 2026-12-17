// Database Integration Tests
// Tests for the database layer and migrations

use spacepilot::models::*;
use spacepilot::storage::{initialize_database_at, Database};
use sqlx::Row;
use std::sync::Arc;
use tempfile::tempdir;
use tokio;

async fn isolated_db() -> (tempfile::TempDir, sqlx::SqlitePool) {
    let dir = tempdir().expect("create temp dir");
    let pool = initialize_database_at(&dir.path().join("spacepilot.db"))
        .await
        .expect("Failed to initialize isolated database");
    (dir, pool)
}

#[tokio::test]
async fn test_database_initialization() {
    let (_dir, pool) = isolated_db().await;
    let db = Database::new(pool.clone());

    // Database should be initialized with all tables
    // Verify by querying sqlite_master
    let tables = sqlx::query("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
        .fetch_all(db.pool())
        .await
        .unwrap();

    let table_names: Vec<String> = tables
        .iter()
        .map(|row| row.get::<String, _>("name"))
        .collect();

    assert!(table_names.contains(&"scan_sessions".to_string()));
    assert!(table_names.contains(&"file_records".to_string()));
    assert!(table_names.contains(&"folder_records".to_string()));
    assert!(table_names.contains(&"recommendations".to_string()));
    assert!(table_names.contains(&"cleanup_operations".to_string()));
    assert!(table_names.contains(&"cleanup_items".to_string()));
    assert!(table_names.contains(&"quarantine_records".to_string()));
    assert!(table_names.contains(&"user_settings".to_string()));
}

#[tokio::test]
async fn test_scan_session_crud() {
    let (_dir, pool) = isolated_db().await;
    let db = Arc::new(Database::new(pool.clone()));

    // Create
    let session = ScanSession {
        id: None,
        drive_letters: vec!["C".to_string(), "D".to_string()],
        started_at: chrono::Utc::now().timestamp(),
        completed_at: None,
        status: ScanSessionStatus::Running,
        total_files: 100,
        total_directories: 50,
        total_size: 10_000_000,
        error_count: 0,
        scan_type: ScanType::Full,
    };

    let session_id = db.create_scan_session(&session).await.unwrap();
    assert!(session_id > 0);

    // Update
    let mut updated_session = session.clone();
    updated_session.id = Some(session_id);
    updated_session.status = ScanSessionStatus::Completed;
    updated_session.completed_at = Some(chrono::Utc::now().timestamp());
    updated_session.total_files = 150;
    updated_session.total_size = 15_000_000;
    updated_session.error_count = 2;

    db.update_scan_session(&updated_session).await.unwrap();

    // Read back
    let sessions = db.get_scan_sessions(10).await.unwrap();
    let retrieved = sessions.iter().find(|s| s.id == Some(session_id)).unwrap();

    assert_eq!(retrieved.status, ScanSessionStatus::Completed);
    assert_eq!(retrieved.total_files, 150);
    assert_eq!(retrieved.total_size, 15_000_000);
    assert_eq!(retrieved.error_count, 2);
    assert!(retrieved.completed_at.is_some());
}

#[tokio::test]
async fn test_file_records_crud() {
    let (_dir, pool) = isolated_db().await;
    let db = Arc::new(Database::new(pool.clone()));

    let session_id = db
        .create_scan_session(&ScanSession {
            id: None,
            drive_letters: vec!["C".to_string()],
            started_at: chrono::Utc::now().timestamp(),
            completed_at: None,
            status: ScanSessionStatus::Running,
            total_files: 0,
            total_directories: 0,
            total_size: 0,
            error_count: 0,
            scan_type: ScanType::Full,
        })
        .await
        .unwrap();

    // Insert file records
    let files = vec![
        FileRecord {
            id: None,
            path: "C:\\test1.txt".to_string(),
            name: "test1.txt".to_string(),
            size: 1024,
            extension: "txt".to_string(),
            category: FileCategory::Documents,
            created_at: chrono::Utc::now().timestamp(),
            modified_at: chrono::Utc::now().timestamp(),
            accessed_at: chrono::Utc::now().timestamp(),
            is_directory: false,
            parent_path: "C:\\".to_string(),
            drive_letter: "C".to_string(),
            scan_session_id: 1,
            file_index: 0,
            content_hash: None,
        },
        FileRecord {
            id: None,
            path: "C:\\test2.jpg".to_string(),
            name: "test2.jpg".to_string(),
            size: 2048,
            extension: "jpg".to_string(),
            category: FileCategory::Images,
            created_at: chrono::Utc::now().timestamp(),
            modified_at: chrono::Utc::now().timestamp(),
            accessed_at: chrono::Utc::now().timestamp(),
            is_directory: false,
            parent_path: "C:\\".to_string(),
            drive_letter: "C".to_string(),
            scan_session_id: 1,
            file_index: 0,
            content_hash: None,
        },
    ];

    db.insert_file_records(&files).await.unwrap();

    // Verify by querying
    let rows = sqlx::query("SELECT COUNT(*) as count FROM file_records WHERE scan_session_id = ?")
        .bind(1)
        .fetch_one(db.pool())
        .await
        .unwrap();

    let count: i64 = rows.get("count");
    assert_eq!(count, 2);
}

#[tokio::test]
async fn test_folder_records_crud() {
    let (_dir, pool) = isolated_db().await;
    let db = Arc::new(Database::new(pool.clone()));

    let session_id = db
        .create_scan_session(&ScanSession {
            id: None,
            drive_letters: vec!["C".to_string()],
            started_at: chrono::Utc::now().timestamp(),
            completed_at: None,
            status: ScanSessionStatus::Running,
            total_files: 0,
            total_directories: 0,
            total_size: 0,
            error_count: 0,
            scan_type: ScanType::Full,
        })
        .await
        .unwrap();

    let folders = vec![FolderRecord {
        id: None,
        path: "C:\\Folder1".to_string(),
        name: "Folder1".to_string(),
        size: 1024,
        file_count: 2,
        directory_count: 1,
        modified_at: chrono::Utc::now().timestamp(),
        parent_path: "C:\\".to_string(),
        drive_letter: "C".to_string(),
        scan_session_id: 1,
    }];

    db.insert_folder_records(&folders).await.unwrap();

    let rows =
        sqlx::query("SELECT COUNT(*) as count FROM folder_records WHERE scan_session_id = ?")
            .bind(1)
            .fetch_one(db.pool())
            .await
            .unwrap();

    let count: i64 = rows.get("count");
    assert_eq!(count, 1);
}

#[tokio::test]
async fn test_recommendations_crud() {
    let (_dir, pool) = isolated_db().await;
    let db = Arc::new(Database::new(pool.clone()));

    let session_id = db
        .create_scan_session(&ScanSession {
            id: None,
            drive_letters: vec!["C".to_string()],
            started_at: chrono::Utc::now().timestamp(),
            completed_at: None,
            status: ScanSessionStatus::Running,
            total_files: 0,
            total_directories: 0,
            total_size: 0,
            error_count: 0,
            scan_type: ScanType::Full,
        })
        .await
        .unwrap();

    let recommendations = vec![Recommendation {
        id: None,
        rec_type: RecommendationType::TemporaryFiles,
        path: "C:\\temp.tmp".to_string(),
        name: "temp.tmp".to_string(),
        size: 1024,
        category: FileCategory::Temporary,
        risk_level: RiskLevel::Green,
        reason: "Temporary file".to_string(),
        description: "Temporary file, 10 days old".to_string(),
        estimated_reclaimable: 1024,
        is_eligible: true,
        scan_session_id: 1,
        metadata: Some(serde_json::json!({"content_hash": "abc123"})),
    }];

    db.insert_recommendations(&recommendations).await.unwrap();

    let recs = db.get_recommendations(1).await.unwrap();
    assert_eq!(recs.len(), 1);
    assert_eq!(recs[0].rec_type, RecommendationType::TemporaryFiles);
    assert_eq!(recs[0].path, "C:\\temp.tmp");
    assert_eq!(recs[0].risk_level, RiskLevel::Green);
    assert_eq!(recs[0].is_eligible, true);
}

#[tokio::test]
async fn test_cleanup_operations_crud() {
    let (_dir, pool) = isolated_db().await;
    let db = Arc::new(Database::new(pool.clone()));

    let session_id = db
        .create_scan_session(&ScanSession {
            id: None,
            drive_letters: vec!["C".to_string()],
            started_at: chrono::Utc::now().timestamp(),
            completed_at: None,
            status: ScanSessionStatus::Running,
            total_files: 0,
            total_directories: 0,
            total_size: 0,
            error_count: 0,
            scan_type: ScanType::Full,
        })
        .await
        .unwrap();

    let operation = CleanupOperation {
        id: None,
        scan_session_id: 1,
        started_at: chrono::Utc::now().timestamp(),
        completed_at: None,
        status: CleanupStatus::Running,
        total_selected: 5,
        total_size: 1024,
        succeeded_count: 0,
        failed_count: 0,
        method: CleanupMethod::RecycleBin,
    };

    let operation_id = db.create_cleanup_operation(&operation).await.unwrap();
    assert!(operation_id > 0);

    // Update
    let mut updated = operation.clone();
    updated.id = Some(operation_id);
    updated.status = CleanupStatus::Completed;
    updated.completed_at = Some(chrono::Utc::now().timestamp());
    updated.succeeded_count = 5;
    updated.failed_count = 0;

    db.update_cleanup_operation(&updated).await.unwrap();

    let ops = db.get_cleanup_history(10).await.unwrap();
    let op = ops.iter().find(|o| o.id == Some(operation_id)).unwrap();

    assert_eq!(op.status, CleanupStatus::Completed);
    assert_eq!(op.succeeded_count, 5);
    assert_eq!(op.failed_count, 0);
    assert!(op.completed_at.is_some());
}

#[tokio::test]
async fn test_cleanup_items_crud() {
    let (_dir, pool) = isolated_db().await;
    let db = Arc::new(Database::new(pool.clone()));

    let session_id = db
        .create_scan_session(&ScanSession {
            id: None,
            drive_letters: vec!["C".to_string()],
            started_at: chrono::Utc::now().timestamp(),
            completed_at: None,
            status: ScanSessionStatus::Running,
            total_files: 0,
            total_directories: 0,
            total_size: 0,
            error_count: 0,
            scan_type: ScanType::Full,
        })
        .await
        .unwrap();

    let operation_id = db
        .create_cleanup_operation(&CleanupOperation {
            id: None,
            scan_session_id: 1,
            started_at: chrono::Utc::now().timestamp(),
            completed_at: None,
            status: CleanupStatus::Running,
            total_selected: 2,
            total_size: 2048,
            succeeded_count: 0,
            failed_count: 0,
            method: CleanupMethod::RecycleBin,
        })
        .await
        .unwrap();

    let items = vec![
        CleanupItem {
            id: None,
            operation_id,
            path: "C:\\test1.tmp".to_string(),
            name: "test1.tmp".to_string(),
            size: 1024,
            status: CleanupItemStatus::Success,
            error: None,
            original_path: None,
        },
        CleanupItem {
            id: None,
            operation_id,
            path: "C:\\test2.tmp".to_string(),
            name: "test2.tmp".to_string(),
            size: 2048,
            status: CleanupItemStatus::Failed,
            error: Some("Permission denied".to_string()),
            original_path: None,
        },
    ];

    db.insert_cleanup_items(&items).await.unwrap();

    let rows = sqlx::query("SELECT COUNT(*) as count FROM cleanup_items WHERE operation_id = ?")
        .bind(1)
        .fetch_one(&pool)
        .await
        .unwrap();

    let count: i64 = rows.get("count");
    assert_eq!(count, 2);
}

#[tokio::test]
async fn test_quarantine_records_crud() {
    let (_dir, pool) = isolated_db().await;
    let db = Arc::new(Database::new(pool.clone()));

    let session_id = db
        .create_scan_session(&ScanSession {
            id: None,
            drive_letters: vec!["C".to_string()],
            started_at: chrono::Utc::now().timestamp(),
            completed_at: None,
            status: ScanSessionStatus::Completed,
            total_files: 1,
            total_directories: 0,
            total_size: 1024,
            error_count: 0,
            scan_type: ScanType::Full,
        })
        .await
        .unwrap();

    let op_id = db
        .create_cleanup_operation(&CleanupOperation {
            id: None,
            scan_session_id: session_id,
            started_at: chrono::Utc::now().timestamp(),
            completed_at: None,
            status: CleanupStatus::Completed,
            total_selected: 1,
            total_size: 1024,
            succeeded_count: 1,
            failed_count: 0,
            method: CleanupMethod::Quarantine,
        })
        .await
        .unwrap();

    let records = vec![QuarantineRecord {
        id: None,
        original_path: "C:\\test.txt".to_string(),
        quarantine_path: "C:\\Quarantine\\test.txt".to_string(),
        name: "test.txt".to_string(),
        size: 1024,
        deleted_at: chrono::Utc::now().timestamp(),
        cleanup_operation_id: op_id,
        metadata: None,
    }];

    db.insert_quarantine_records(&records).await.unwrap();

    let records = db.get_quarantine_records(10).await.unwrap();
    assert_eq!(records.len(), 1);
    assert_eq!(records[0].original_path, "C:\\test.txt");
    assert_eq!(records[0].name, "test.txt");
    assert_eq!(records[0].size, 1024);
}

#[tokio::test]
async fn test_user_settings_crud() {
    let (_dir, pool) = isolated_db().await;
    let db = Arc::new(Database::new(pool.clone()));

    // Get default settings
    let settings = db.get_user_settings().await.unwrap();
    assert_eq!(settings.theme, Theme::Dark);
    assert!(!settings.scan_hidden_files);
    assert!(!settings.scan_system_files);
    assert_eq!(
        settings.large_file_thresholds,
        vec![
            100 * 1024 * 1024,
            500 * 1024 * 1024,
            1024 * 1024 * 1024,
            5 * 1024 * 1024 * 1024,
        ]
    );
    assert!(!settings.include_removable_drives);
    assert!(!settings.include_network_drives);
    assert!(settings.auto_refresh_drives);
    assert_eq!(settings.max_quarantine_size, 10 * 1024 * 1024 * 1024);
    assert!(settings.confirm_before_cleanup);
    assert!(!settings.show_protected_files);

    // Update settings
    let mut updated = settings.clone();
    updated.theme = Theme::Light;
    updated.scan_hidden_files = true;
    updated.large_file_thresholds = vec![50 * 1024 * 1024, 100 * 1024 * 1024];

    db.update_user_settings(&updated).await.unwrap();

    let retrieved = db.get_user_settings().await.unwrap();
    assert_eq!(retrieved.theme, Theme::Light);
    assert!(retrieved.scan_hidden_files);
    assert_eq!(
        retrieved.large_file_thresholds,
        vec![50 * 1024 * 1024, 100 * 1024 * 1024]
    );
}

#[tokio::test]
async fn test_database_migrations() {
    let (_dir, pool) = isolated_db().await;
    let db = Arc::new(Database::new(pool.clone()));

    // Verify migration ran by checking for trigger
    let triggers = sqlx::query(
        "SELECT name FROM sqlite_master WHERE type='trigger' AND name='update_user_settings_timestamp'"
    )
    .fetch_all(&pool)
    .await
    .unwrap();

    assert_eq!(triggers.len(), 1);

    // Verify indexes exist
    let indexes =
        sqlx::query("SELECT name FROM sqlite_master WHERE type='index' AND name LIKE 'idx_%'")
            .fetch_all(&pool)
            .await
            .unwrap();

    let index_names: Vec<String> = indexes
        .iter()
        .map(|row| row.get::<String, _>("name"))
        .collect();

    assert!(index_names.contains(&"idx_file_records_scan_session".to_string()));
    assert!(index_names.contains(&"idx_file_records_category".to_string()));
    assert!(index_names.contains(&"idx_file_records_size".to_string()));
    assert!(index_names.contains(&"idx_file_records_is_directory".to_string()));
    assert!(index_names.contains(&"idx_file_records_drive_letter".to_string()));
    assert!(index_names.contains(&"idx_folder_records_scan_session".to_string()));
    assert!(index_names.contains(&"idx_folder_records_size".to_string()));
    assert!(index_names.contains(&"idx_folder_records_drive_letter".to_string()));
    assert!(index_names.contains(&"idx_recommendations_scan_session".to_string()));
    assert!(index_names.contains(&"idx_recommendations_risk_level".to_string()));
    assert!(index_names.contains(&"idx_recommendations_is_eligible".to_string()));
    assert!(index_names.contains(&"idx_recommendations_rec_type".to_string()));
    assert!(index_names.contains(&"idx_cleanup_operations_started_at".to_string()));
    assert!(index_names.contains(&"idx_cleanup_items_operation".to_string()));
    assert!(index_names.contains(&"idx_quarantine_records_deleted_at".to_string()));
    assert!(index_names.contains(&"idx_quarantine_records_operation".to_string()));
}

#[tokio::test]
async fn test_foreign_key_constraints() {
    let (_dir, pool) = isolated_db().await;
    let db = Arc::new(Database::new(pool.clone()));

    let session_id = db
        .create_scan_session(&ScanSession {
            id: None,
            drive_letters: vec!["C".to_string()],
            started_at: chrono::Utc::now().timestamp(),
            completed_at: None,
            status: ScanSessionStatus::Running,
            total_files: 0,
            total_directories: 0,
            total_size: 0,
            error_count: 0,
            scan_type: ScanType::Full,
        })
        .await
        .unwrap();

    // Insert file record
    db.insert_file_records(&[FileRecord {
        id: None,
        path: "C:\\test.txt".to_string(),
        name: "test.txt".to_string(),
        size: 1024,
        extension: "txt".to_string(),
        category: FileCategory::Documents,
        created_at: chrono::Utc::now().timestamp(),
        modified_at: chrono::Utc::now().timestamp(),
        accessed_at: chrono::Utc::now().timestamp(),
        is_directory: false,
        parent_path: "C:\\".to_string(),
        drive_letter: "C".to_string(),
        scan_session_id: 1,
        file_index: 0,
        content_hash: None,
    }])
    .await
    .unwrap();

    // Delete session should cascade delete file records
    sqlx::query("DELETE FROM scan_sessions WHERE id = ?")
        .bind(1)
        .execute(&pool)
        .await
        .unwrap();

    let count: i64 =
        sqlx::query("SELECT COUNT(*) as count FROM file_records WHERE scan_session_id = ?")
            .bind(1)
            .fetch_one(&pool)
            .await
            .unwrap()
            .get("count");

    assert_eq!(count, 0); // Cascaded delete
}

#[tokio::test]
async fn test_transaction_rollback() {
    let (_dir, pool) = isolated_db().await;
    let db = Arc::new(Database::new(pool.clone()));

    let session_id = db
        .create_scan_session(&ScanSession {
            id: None,
            drive_letters: vec!["C".to_string()],
            started_at: chrono::Utc::now().timestamp(),
            completed_at: None,
            status: ScanSessionStatus::Running,
            total_files: 0,
            total_directories: 0,
            total_size: 0,
            error_count: 0,
            scan_type: ScanType::Full,
        })
        .await
        .unwrap();

    // Start transaction
    let mut tx = pool.begin().await.unwrap();

    // Insert file record
    sqlx::query(
        r#"
        INSERT INTO file_records (path, name, size, extension, category, created_at, modified_at, accessed_at, is_directory, parent_path, drive_letter, scan_session_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        "#
    )
    .bind("C:\\test.txt")
    .bind("test.txt")
    .bind(1024)
    .bind("txt")
    .bind(serde_json::to_string(&FileCategory::Documents).unwrap())
    .bind(chrono::Utc::now().timestamp())
    .bind(chrono::Utc::now().timestamp())
    .bind(chrono::Utc::now().timestamp())
    .bind(false)
    .bind("C:\\")
    .bind("C")
    .bind(1)
    .execute(&mut *tx)
    .await
    .unwrap();

    // Rollback
    tx.rollback().await.unwrap();

    // Verify rollback worked
    let count: i64 =
        sqlx::query("SELECT COUNT(*) as count FROM file_records WHERE scan_session_id = ?")
            .bind(1)
            .fetch_one(&pool)
            .await
            .unwrap()
            .get("count");

    assert_eq!(count, 0);
}

#[tokio::test]
async fn test_wal_mode_enabled() {
    let (_dir, pool) = isolated_db().await;

    // Check WAL mode is enabled
    let row = sqlx::query("PRAGMA journal_mode")
        .fetch_one(&pool)
        .await
        .unwrap();

    let journal_mode: String = row.get(0);
    assert_eq!(journal_mode.to_uppercase(), "WAL");
}

// --- Regression tests for the Tauri managed database state bug ---
//
// Root cause (see docs/DATABASE_STATE_ROOT_CAUSE.md): src-tauri/src/lib.rs originally
// registered `app.manage(Arc::new(db))` where `db` was a raw `SqlitePool`. Every
// database-dependent Tauri command declares `State<'_, Arc<Database>>`, so Tauri could
// not resolve the managed state and every such command failed with:
//
//   "state not managed for field 'db' on command '...' ... You must call '.manage()'"
//
// Fix: wrap the pool in the application's `Database` state type and register that exact
// type: `app.manage(Arc::new(Database::new(db)))`. The tests below prove the wrapper
// exposes every method the commands rely on and that state-backed operations behave
// correctly across persistence, failure, and concurrency.

#[tokio::test]
async fn test_managed_state_wrapper_exposes_command_methods() {
    let (_dir, pool) = isolated_db().await;
    let db = Database::new(pool);

    // Every method invoked by the database-backed Tauri commands must be reachable
    // on the managed `Database` state type.
    let _ = db.pool();

    let session_id = db
        .create_scan_session(&ScanSession {
            id: None,
            drive_letters: vec!["temp".to_string()],
            started_at: 0,
            completed_at: None,
            status: ScanSessionStatus::Running,
            total_files: 0,
            total_directories: 0,
            total_size: 0,
            error_count: 0,
            scan_type: ScanType::Full,
        })
        .await
        .unwrap();
    assert!(session_id > 0);

    let sessions = db.get_scan_sessions(10).await.unwrap();
    assert!(!sessions.is_empty());

    let _ = db.get_user_settings().await.unwrap();
    let _ = db.get_recommendations(session_id).await.unwrap();
    let _ = db.get_category_stats(session_id).await.unwrap();
    let _ = db.get_cleanup_history(10).await.unwrap();
    let _ = db.get_quarantine_records(10).await.unwrap();
    let _ = db.get_large_files(session_id, 0, 10).await.unwrap();
}

#[tokio::test]
async fn test_start_scan_database_access_persists_session() {
    let (_dir, pool) = isolated_db().await;
    let db = Arc::new(Database::new(pool));

    // Mirrors the database portion of the `start_scan` command.
    let session_id = db
        .create_scan_session(&ScanSession {
            id: None,
            drive_letters: vec!["D".to_string()],
            started_at: chrono::Utc::now().timestamp(),
            completed_at: None,
            status: ScanSessionStatus::Running,
            total_files: 0,
            total_directories: 0,
            total_size: 0,
            error_count: 0,
            scan_type: ScanType::Full,
        })
        .await
        .unwrap();

    let session = ScanSession {
        id: Some(session_id),
        drive_letters: vec!["D".to_string()],
        started_at: chrono::Utc::now().timestamp(),
        completed_at: None,
        status: ScanSessionStatus::Running,
        total_files: 42,
        total_directories: 7,
        total_size: 1_234_567,
        error_count: 0,
        scan_type: ScanType::Full,
    };
    db.update_scan_session(&session).await.unwrap();

    let sessions = db.get_scan_sessions(10).await.unwrap();
    let retrieved = sessions
        .iter()
        .find(|s| s.id == Some(session_id))
        .expect("started scan session must be retrievable");
    assert_eq!(retrieved.status, ScanSessionStatus::Running);
    assert_eq!(retrieved.total_files, 42);
    assert_eq!(retrieved.total_size, 1_234_567);
}

#[tokio::test]
async fn test_get_scan_history_database_access() {
    let (_dir, pool) = isolated_db().await;
    let db = Arc::new(Database::new(pool));

    // Mirrors the database portion of the `get_scan_history` command.
    let id1 = db
        .create_scan_session(&ScanSession {
            id: None,
            drive_letters: vec!["C".to_string()],
            started_at: 100,
            completed_at: None,
            status: ScanSessionStatus::Completed,
            total_files: 10,
            total_directories: 2,
            total_size: 1000,
            error_count: 0,
            scan_type: ScanType::Full,
        })
        .await
        .unwrap();
    let id2 = db
        .create_scan_session(&ScanSession {
            id: None,
            drive_letters: vec!["D".to_string()],
            started_at: 200,
            completed_at: None,
            status: ScanSessionStatus::Completed,
            total_files: 20,
            total_directories: 4,
            total_size: 2000,
            error_count: 1,
            scan_type: ScanType::Quick,
        })
        .await
        .unwrap();

    let history = db.get_scan_sessions(10).await.unwrap();
    assert_eq!(history.len(), 2);
    // Most recent first.
    assert_eq!(history[0].id, Some(id2));
    assert_eq!(history[1].id, Some(id1));
}

#[tokio::test]
async fn test_scan_history_survives_database_reopen() {
    let dir = tempdir().expect("create temp dir");
    let db_path = dir.path().join("spacepilot.db");

    // First "session": initialize, insert a scan session, then drop the handle.
    {
        let pool = initialize_database_at(&db_path)
            .await
            .expect("Failed to initialize database");
        let db = Arc::new(Database::new(pool));
        let session_id = db
            .create_scan_session(&ScanSession {
                id: None,
                drive_letters: vec!["C".to_string()],
                started_at: 777,
                completed_at: None,
                status: ScanSessionStatus::Completed,
                total_files: 123,
                total_directories: 5,
                total_size: 999,
                error_count: 0,
                scan_type: ScanType::Full,
            })
            .await
            .unwrap();
        assert_eq!(session_id, 1);
        // Explicitly drop so the next block reopens the file (pool is dropped via db).
        drop(db);
    }

    // Second "session": reopen the same database file (simulates application restart).
    let pool = initialize_database_at(&db_path)
        .await
        .expect("Failed to reinitialize database after restart");
    let db = Arc::new(Database::new(pool));
    let sessions = db.get_scan_sessions(10).await.unwrap();
    assert_eq!(sessions.len(), 1);
    assert_eq!(sessions[0].started_at, 777);
    assert_eq!(sessions[0].total_files, 123);
    assert_eq!(sessions[0].status, ScanSessionStatus::Completed);
    drop(db);
    let _ = dir.close();
}

#[tokio::test]
async fn test_database_failure_produces_meaningful_error() {
    let (_dir, pool) = isolated_db().await;
    let db = Database::new(pool);

    // Querying a nonexistent table must surface a clear sqlx error rather than
    // silently succeeding or panicking.
    let result = sqlx::query("SELECT * FROM does_not_exist_table_xyz")
        .fetch_all(db.pool())
        .await;
    let err = if let Err(err) = result {
        err
    } else {
        panic!("expected a table-not-found error, but the query succeeded");
    };
    let message = err.to_string();
    assert!(
        message.contains("does_not_exist_table_xyz") || message.contains("no such table"),
        "expected a table-not-found style error, got: {message}"
    );
}

#[tokio::test]
async fn test_concurrent_database_operations_do_not_corrupt_state() {
    let (_dir, pool) = isolated_db().await;
    let db = Arc::new(Database::new(pool));

    let session_id = db
        .create_scan_session(&ScanSession {
            id: None,
            drive_letters: vec!["C".to_string()],
            started_at: 0,
            completed_at: None,
            status: ScanSessionStatus::Running,
            total_files: 0,
            total_directories: 0,
            total_size: 0,
            error_count: 0,
            scan_type: ScanType::Full,
        })
        .await
        .unwrap();

    let mut handles = Vec::new();
    for i in 0..8u64 {
        let db_clone = db.clone();
        let sid = session_id;
        handles.push(tokio::spawn(async move {
            let file = FileRecord {
                id: None,
                path: format!("concurrent\\file_{i}.txt"),
                name: format!("file_{i}.txt", i = i),
                size: i * 100,
                extension: "txt".to_string(),
                category: FileCategory::Documents,
                created_at: 0,
                modified_at: 0,
                accessed_at: 0,
                is_directory: false,
                parent_path: "concurrent\\".to_string(),
                drive_letter: "C".to_string(),
                scan_session_id: sid,
                file_index: i,
                content_hash: None,
            };
            db_clone
                .insert_file_records(&[file])
                .await
                .expect("concurrent insert must succeed");
        }));
    }
    for h in handles {
        h.await.expect("task must not panic");
    }

    let rows = sqlx::query("SELECT COUNT(*) as count FROM file_records WHERE scan_session_id = ?")
        .bind(session_id)
        .fetch_one(db.pool())
        .await
        .unwrap();
    let count: i64 = rows.get("count");
    assert_eq!(count, 8, "all concurrent inserts must be persisted");
}
