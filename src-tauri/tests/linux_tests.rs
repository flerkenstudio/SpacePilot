//! Linux-specific integration tests.
//! These replace the Windows-only integration tests (gated behind `target_os = "windows"`)
//! and verify SQLite migrations, the safety engine, and the cleanup engine on Linux.
//!
//! Each database test opens its own isolated temp database so tests can run in parallel.

use spacepilot::cleanup::CleanupEngine;
use spacepilot::models::*;
use spacepilot::safety::SafetyEngine;
use spacepilot::storage::Database;
use sqlx::{Row, SqlitePool};
use std::sync::Arc;
use tempfile::tempdir;

async fn isolated_db() -> (SqlitePool, tempfile::TempDir) {
    let dir = tempdir().expect("create temp dir");
    let db_path = dir.path().join("spacepilot.db");
    let pool = SqlitePool::connect(&format!("sqlite://{}?mode=rwc", db_path.display()))
        .await
        .expect("connect to isolated db");
    let _ = sqlx::query("PRAGMA journal_mode=WAL").execute(&pool).await;
    sqlx::migrate!("./migrations")
        .run(&pool)
        .await
        .expect("run migrations");
    (pool, dir)
}

#[tokio::test]
async fn test_database_migrations_create_tables_and_columns() {
    let (pool, _dir) = isolated_db().await;

    // Verify the core tables exist after migrations run.
    let tables: Vec<String> =
        sqlx::query("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
            .fetch_all(&pool)
            .await
            .expect("query tables")
            .into_iter()
            .map(|r| r.get::<String, _>("name"))
            .collect();

    for expected in [
        "scan_sessions",
        "file_records",
        "folder_records",
        "recommendations",
        "cleanup_operations",
        "cleanup_items",
        "quarantine_records",
        "user_settings",
    ] {
        assert!(
            tables.iter().any(|t| t == expected),
            "missing table: {expected}"
        );
    }

    // Verify migration 2 added content_hash and file_index columns to file_records.
    let cols: Vec<String> = sqlx::query("SELECT name FROM pragma_table_info('file_records')")
        .fetch_all(&pool)
        .await
        .expect("query file_records columns")
        .into_iter()
        .map(|r| r.get::<String, _>("name"))
        .collect();

    assert!(
        cols.iter().any(|c| c == "content_hash"),
        "content_hash column missing"
    );
    assert!(
        cols.iter().any(|c| c == "file_index"),
        "file_index column missing"
    );

    // Verify migration 3 added scan_type to scan_sessions.
    let cols: Vec<String> = sqlx::query("SELECT name FROM pragma_table_info('scan_sessions')")
        .fetch_all(&pool)
        .await
        .expect("query scan_sessions columns")
        .into_iter()
        .map(|r| r.get::<String, _>("name"))
        .collect();
    assert!(
        cols.iter().any(|c| c == "scan_type"),
        "scan_type column missing"
    );
}

#[tokio::test]
async fn test_database_wal_mode_and_crud() {
    let (pool, _dir) = isolated_db().await;
    let db = Arc::new(Database::new(pool));

    let session_id = db
        .create_scan_session(&ScanSession {
            id: None,
            drive_letters: vec!["/".to_string()],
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
        .expect("create scan session");

    let sessions = db.get_scan_sessions(10).await.expect("get scan sessions");
    assert!(!sessions.is_empty());
    assert_eq!(sessions[0].id, Some(session_id));

    let file_record = FileRecord {
        id: None,
        path: "/tmp/spacepilot_test_file.txt".to_string(),
        name: "spacepilot_test_file.txt".to_string(),
        size: 1234,
        extension: "txt".to_string(),
        category: FileCategory::Documents,
        created_at: chrono::Utc::now().timestamp(),
        modified_at: chrono::Utc::now().timestamp(),
        accessed_at: chrono::Utc::now().timestamp(),
        is_directory: false,
        parent_path: "/tmp".to_string(),
        drive_letter: "/".to_string(),
        scan_session_id: session_id,
        content_hash: Some("abc123".to_string()),
        file_index: 0,
    };

    db.insert_file_records(&[file_record])
        .await
        .expect("insert file record");

    let records = db
        .get_file_records_for_session(session_id)
        .await
        .expect("get file records");
    assert_eq!(records.len(), 1);
    assert_eq!(records[0].path, "/tmp/spacepilot_test_file.txt");

    // VACUUM and REINDEX are safe, non-destructive operations.
    db.vacuum_database().await.expect("vacuum");
    db.reindex_database().await.expect("reindex");
}

#[test]
fn test_safety_engine_linux_paths_not_protected() {
    let engine = SafetyEngine::new();

    // Ordinary Linux user paths must not be treated as protected Windows system paths.
    assert!(!engine.is_protected("/home/user/document.pdf"));
    assert!(!engine.is_protected("/tmp/spacepilot_test.txt"));
    assert!(!engine.is_protected("/var/log/syslog"));

    // A file named pagefile.sys is still flagged by the reserved-filename rule.
    assert!(engine.is_protected("/tmp/pagefile.sys"));
    assert!(engine.is_protected("/home/user/hiberfil.sys"));

    // Cleanup is disallowed for reserved system filenames.
    assert!(!engine.is_cleanup_allowed("/tmp/pagefile.sys", RecommendationType::TemporaryFiles));
}

#[tokio::test]
async fn test_cleanup_engine_creation_with_temp_quarantine() {
    let (pool, tmp) = isolated_db().await;
    let db = Arc::new(Database::new(pool));

    let quarantine_dir = tmp.path().join("quarantine");
    let engine = CleanupEngine::new(db.as_ref().clone(), quarantine_dir.clone());
    assert_eq!(engine.quarantine_dir, quarantine_dir);

    // Quarantine size on an empty DB is zero.
    let size = engine
        .get_quarantine_size()
        .await
        .expect("get quarantine size");
    assert_eq!(size, 0);

    // Clear on an empty DB succeeds.
    let cleared = engine
        .clear_quarantine(None)
        .await
        .expect("clear quarantine");
    assert_eq!(cleared, 0);
}

#[tokio::test]
async fn test_verify_file_identity_same_path_with_hash() {
    let (pool, tmp) = isolated_db().await;
    let db = Arc::new(Database::new(pool));
    let quarantine_dir = tmp.path().join("quarantine");
    let engine = CleanupEngine::new(db.as_ref().clone(), quarantine_dir);

    let dir = tempfile::tempdir().expect("temp dir");
    let file = dir.path().join("identity.txt");
    std::fs::write(&file, "deterministic content").unwrap();

    let hash = CleanupEngine::compute_content_hash(&file).unwrap();

    // Same path, correct hash -> identity verified.
    let result = engine
        .verify_file_identity(&file, &file, Some(&hash))
        .expect("verify_file_identity should not error");
    assert!(result, "same path with matching hash should be identical");

    // Wrong hash -> rejected.
    let result = engine
        .verify_file_identity(
            &file,
            &file,
            Some("0000000000000000000000000000000000000000000000000000000000000000"),
        )
        .expect("verify_file_identity should not error");
    assert!(!result, "wrong hash should fail identity");
}

#[tokio::test]
async fn test_verify_file_identity_different_content_rejected() {
    let (pool, tmp) = isolated_db().await;
    let db = Arc::new(Database::new(pool));
    let quarantine_dir = tmp.path().join("quarantine");
    let engine = CleanupEngine::new(db.as_ref().clone(), quarantine_dir);

    let dir = tempfile::tempdir().expect("temp dir");
    let file1 = dir.path().join("one.txt");
    let file2 = dir.path().join("two.txt");
    std::fs::write(&file1, "content one").unwrap();
    std::fs::write(&file2, "content two").unwrap();

    let hash1 = CleanupEngine::compute_content_hash(&file1).unwrap();

    // Verifying file2 with file1's hash must fail (different content).
    let result = engine
        .verify_file_identity(&file1, &file2, Some(&hash1))
        .expect("verify_file_identity should not error");
    assert!(!result, "different content should fail identity");
}

#[tokio::test]
async fn test_compute_content_hash_deterministic() {
    let dir = tempfile::tempdir().expect("temp dir");
    let file = dir.path().join("hash.txt");
    std::fs::write(&file, "stable content").unwrap();

    let h1 = CleanupEngine::compute_content_hash(&file).unwrap();
    let h2 = CleanupEngine::compute_content_hash(&file).unwrap();
    assert_eq!(h1, h2);
    assert!(!h1.is_empty());
}
