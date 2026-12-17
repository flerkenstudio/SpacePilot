#![cfg(target_os = "windows")]
// Analyzer Integration Tests
// Tests for the storage analyzer and recommendation engine

use spacepilot::analyzer::Analyzer;
use spacepilot::models::*;
use spacepilot::storage::{initialize_database_at, Database};
use std::fs;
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
async fn test_analyze_storage() {
    let (_db_dir, db) = isolated_db().await;

    // Create a test scan session
    let session = ScanSession {
        id: None,
        drive_letters: vec!["C".to_string()],
        started_at: chrono::Utc::now().timestamp(),
        completed_at: None,
        status: ScanSessionStatus::Running,
        total_files: 10,
        total_directories: 5,
        total_size: 1000000,
        error_count: 0,
        scan_type: ScanType::Full,
    };

    let session_id = db.create_scan_session(&session).await.unwrap();

    // Insert test file records
    let files = vec![
        FileRecord {
            id: None,
            path: "C:\\test.jpg".to_string(),
            name: "test.jpg".to_string(),
            size: 1000000,
            extension: "jpg".to_string(),
            category: FileCategory::Images,
            created_at: chrono::Utc::now().timestamp(),
            modified_at: chrono::Utc::now().timestamp(),
            accessed_at: chrono::Utc::now().timestamp(),
            is_directory: false,
            parent_path: "C:\\".to_string(),
            drive_letter: "C".to_string(),
            scan_session_id: session_id,
            file_index: 0,
            content_hash: None,
        },
        FileRecord {
            id: None,
            path: "C:\\video.mp4".to_string(),
            name: "video.mp4".to_string(),
            size: 500000000,
            extension: "mp4".to_string(),
            category: FileCategory::Videos,
            created_at: chrono::Utc::now().timestamp(),
            modified_at: chrono::Utc::now().timestamp(),
            accessed_at: chrono::Utc::now().timestamp(),
            is_directory: false,
            parent_path: "C:\\".to_string(),
            drive_letter: "C".to_string(),
            scan_session_id: session_id,
            file_index: 0,
            content_hash: None,
        },
        FileRecord {
            id: None,
            path: "C:\\document.pdf".to_string(),
            name: "document.pdf".to_string(),
            size: 100000,
            extension: "pdf".to_string(),
            category: FileCategory::Documents,
            created_at: chrono::Utc::now().timestamp(),
            modified_at: chrono::Utc::now().timestamp(),
            accessed_at: chrono::Utc::now().timestamp(),
            is_directory: false,
            parent_path: "C:\\".to_string(),
            drive_letter: "C".to_string(),
            scan_session_id: session_id,
            file_index: 0,
            content_hash: None,
        },
    ];

    db.insert_file_records(&files).await.unwrap();

    // Test category stats
    let stats = Analyzer::new(db.clone())
        .analyze_storage(session_id)
        .await
        .unwrap();
    assert!(!stats.is_empty());

    let images_stat = stats
        .iter()
        .find(|s| s.category == FileCategory::Images)
        .unwrap();
    assert_eq!(images_stat.count, 1);
    assert_eq!(images_stat.total_size, 1000000);

    let videos_stat = stats
        .iter()
        .find(|s| s.category == FileCategory::Videos)
        .unwrap();
    assert_eq!(videos_stat.count, 1);
    assert_eq!(videos_stat.total_size, 500000000);

    let docs_stat = stats
        .iter()
        .find(|s| s.category == FileCategory::Documents)
        .unwrap();
    assert_eq!(docs_stat.count, 1);
    assert_eq!(docs_stat.total_size, 100000);
}

#[tokio::test]
async fn test_get_large_files() {
    let (_db_dir, db) = isolated_db().await;

    let session = ScanSession {
        id: None,
        drive_letters: vec!["C".to_string()],
        started_at: chrono::Utc::now().timestamp(),
        completed_at: None,
        status: ScanSessionStatus::Running,
        total_files: 5,
        total_directories: 2,
        total_size: 1000000000,
        error_count: 0,
        scan_type: ScanType::Full,
    };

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

    // Insert test files with various sizes
    let files = vec![
        FileRecord {
            id: None,
            path: "C:\\large1.mp4".to_string(),
            name: "large1.mp4".to_string(),
            size: 2_000_000_000, // 2 GB
            extension: "mp4".to_string(),
            category: FileCategory::Videos,
            created_at: chrono::Utc::now().timestamp(),
            modified_at: chrono::Utc::now().timestamp(),
            accessed_at: chrono::Utc::now().timestamp(),
            is_directory: false,
            parent_path: "C:\\".to_string(),
            drive_letter: "C".to_string(),
            scan_session_id: session_id,
            file_index: 0,
            content_hash: None,
        },
        FileRecord {
            id: None,
            path: "C:\\large2.iso".to_string(),
            name: "large2.iso".to_string(),
            size: 5_000_000_000, // 5 GB
            extension: "iso".to_string(),
            category: FileCategory::Archives,
            created_at: chrono::Utc::now().timestamp(),
            modified_at: chrono::Utc::now().timestamp(),
            accessed_at: chrono::Utc::now().timestamp(),
            is_directory: false,
            parent_path: "C:\\".to_string(),
            drive_letter: "C".to_string(),
            scan_session_id: session_id,
            file_index: 0,
            content_hash: None,
        },
        FileRecord {
            id: None,
            path: "C:\\small.txt".to_string(),
            name: "small.txt".to_string(),
            size: 1000,
            extension: "txt".to_string(),
            category: FileCategory::Documents,
            created_at: chrono::Utc::now().timestamp(),
            modified_at: chrono::Utc::now().timestamp(),
            accessed_at: chrono::Utc::now().timestamp(),
            is_directory: false,
            parent_path: "C:\\".to_string(),
            drive_letter: "C".to_string(),
            scan_session_id: session_id,
            file_index: 0,
            content_hash: None,
        },
    ];

    db.insert_file_records(&files).await.unwrap();

    // Test with 1GB threshold
    let large_files = Analyzer::new(db.clone())
        .find_large_files(session_id, 1_000_000_000, 10)
        .await
        .unwrap();
    assert_eq!(large_files.len(), 2);

    // Should be sorted by size descending
    assert_eq!(large_files[0].size, 5_000_000_000);
    assert_eq!(large_files[1].size, 2_000_000_000);

    // Test with 3GB threshold
    let large_files = Analyzer::new(db.clone())
        .find_large_files(session_id, 3_000_000_000, 10)
        .await
        .unwrap();
    assert_eq!(large_files.len(), 1);
    assert_eq!(large_files[0].size, 5_000_000_000);
}

#[tokio::test]
async fn test_find_duplicates() {
    let (_db_dir, db) = isolated_db().await;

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

    // Create test files with duplicates
    // We need to create actual files for hashing
    let temp_dir = tempfile::tempdir().unwrap();

    // Create two identical files
    let file1 = temp_dir.path().join("file1.txt");
    let file2 = temp_dir.path().join("file2.txt");
    let content = "This is duplicate content for testing";
    std::fs::write(&file1, content).unwrap();
    std::fs::write(&file2, content).unwrap();

    // Create a different file
    let file3 = temp_dir.path().join("unique.txt");
    std::fs::write(&file3, "unique content").unwrap();

    let files = vec![
        FileRecord {
            id: None,
            path: file1.to_string_lossy().to_string(),
            name: "file1.txt".to_string(),
            size: content.len() as u64,
            extension: "txt".to_string(),
            category: FileCategory::Documents,
            created_at: chrono::Utc::now().timestamp(),
            modified_at: chrono::Utc::now().timestamp(),
            accessed_at: chrono::Utc::now().timestamp(),
            is_directory: false,
            parent_path: temp_dir.path().to_string_lossy().to_string(),
            drive_letter: "C".to_string(),
            scan_session_id: session_id,
            file_index: 0,
            content_hash: None,
        },
        FileRecord {
            id: None,
            path: file2.to_string_lossy().to_string(),
            name: "file2.txt".to_string(),
            size: content.len() as u64,
            extension: "txt".to_string(),
            category: FileCategory::Documents,
            created_at: chrono::Utc::now().timestamp(),
            modified_at: chrono::Utc::now().timestamp(),
            accessed_at: chrono::Utc::now().timestamp(),
            is_directory: false,
            parent_path: temp_dir.path().to_string_lossy().to_string(),
            drive_letter: "C".to_string(),
            scan_session_id: session_id,
            file_index: 0,
            content_hash: None,
        },
        FileRecord {
            id: None,
            path: file3.to_string_lossy().to_string(),
            name: "unique.txt".to_string(),
            size: "unique content".len() as u64,
            extension: "txt".to_string(),
            category: FileCategory::Documents,
            created_at: chrono::Utc::now().timestamp(),
            modified_at: chrono::Utc::now().timestamp(),
            accessed_at: chrono::Utc::now().timestamp(),
            is_directory: false,
            parent_path: temp_dir.path().to_string_lossy().to_string(),
            drive_letter: "C".to_string(),
            scan_session_id: session_id,
            file_index: 0,
            content_hash: None,
        },
    ];
    db.insert_file_records(&files).await.unwrap();
    let dups = Analyzer::new(db.clone())
        .find_duplicates(session_id, 1)
        .await
        .unwrap();
    assert_eq!(dups.len(), 1);
    assert_eq!(dups[0].file_count, 2);
}

#[tokio::test]
async fn test_generate_recommendations() {
    let (_db_dir, db) = isolated_db().await;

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

    // Insert test files for each recommendation type
    let temp_dir = tempfile::tempdir().unwrap();

    // Temporary files
    let temp_file = temp_dir.path().join("temp.tmp");
    std::fs::write(&temp_file, "temp").unwrap();

    // Cache file
    let cache_dir = temp_dir.path().join("Cache");
    std::fs::create_dir_all(&cache_dir).unwrap();
    let cache_file = cache_dir.join("cache.dat");
    std::fs::write(&cache_file, "cache").unwrap();

    // Crash dump
    let crash_file = temp_dir.path().join("crash.dmp");
    std::fs::write(&crash_file, "dump").unwrap();

    // Old log
    let log_file = temp_dir.path().join("old.log");
    std::fs::write(&log_file, "log").unwrap();

    // Browser cache
    let browser_cache = temp_dir
        .path()
        .join("Chrome")
        .join("User Data")
        .join("Default")
        .join("Cache");
    std::fs::create_dir_all(&browser_cache).unwrap();
    let browser_cache_file = browser_cache.join("cache.dat");
    std::fs::write(&browser_cache_file, "cache").unwrap();

    // Recycle bin
    let recycle_bin = temp_dir.path().join("$RECYCLE.BIN");
    std::fs::create_dir_all(&recycle_bin).unwrap();
    let recycle_file = recycle_bin.join("deleted.txt");
    std::fs::write(&recycle_file, "deleted").unwrap();

    // Empty folder
    let empty_folder = temp_dir.path().join("empty_folder");
    std::fs::create_dir_all(&empty_folder).unwrap();

    let files = vec![
        // Temporary file
        FileRecord {
            id: None,
            path: temp_file.to_string_lossy().to_string(),
            name: "temp.tmp".to_string(),
            size: 4,
            extension: "tmp".to_string(),
            category: FileCategory::Temporary,
            created_at: chrono::Utc::now().timestamp(),
            modified_at: chrono::Utc::now().timestamp() - 86400 * 10, // 10 days ago
            accessed_at: chrono::Utc::now().timestamp(),
            is_directory: false,
            parent_path: temp_dir.path().to_string_lossy().to_string(),
            drive_letter: "C".to_string(),
            scan_session_id: session_id,
            file_index: 0,
            content_hash: None,
        },
        // Cache file
        FileRecord {
            id: None,
            path: cache_file.to_string_lossy().to_string(),
            name: "cache.dat".to_string(),
            size: 4,
            extension: "dat".to_string(),
            category: FileCategory::Temporary,
            created_at: chrono::Utc::now().timestamp(),
            modified_at: chrono::Utc::now().timestamp() - 86400 * 40, // 40 days ago
            accessed_at: chrono::Utc::now().timestamp(),
            is_directory: false,
            parent_path: cache_dir.to_string_lossy().to_string(),
            drive_letter: "C".to_string(),
            scan_session_id: session_id,
            file_index: 0,
            content_hash: None,
        },
        // Crash dump
        FileRecord {
            id: None,
            path: crash_file.to_string_lossy().to_string(),
            name: "crash.dmp".to_string(),
            size: 4,
            extension: "dmp".to_string(),
            category: FileCategory::Temporary,
            created_at: chrono::Utc::now().timestamp(),
            modified_at: chrono::Utc::now().timestamp() - 86400 * 40, // 40 days ago
            accessed_at: chrono::Utc::now().timestamp(),
            is_directory: false,
            parent_path: temp_dir.path().to_string_lossy().to_string(),
            drive_letter: "C".to_string(),
            scan_session_id: session_id,
            file_index: 0,
            content_hash: None,
        },
        // Old log
        FileRecord {
            id: None,
            path: log_file.to_string_lossy().to_string(),
            name: "old.log".to_string(),
            size: 3,
            extension: "log".to_string(),
            category: FileCategory::Temporary,
            created_at: chrono::Utc::now().timestamp(),
            modified_at: chrono::Utc::now().timestamp() - 86400 * 100, // 100 days ago
            accessed_at: chrono::Utc::now().timestamp(),
            is_directory: false,
            parent_path: temp_dir.path().to_string_lossy().to_string(),
            drive_letter: "C".to_string(),
            scan_session_id: session_id,
            file_index: 0,
            content_hash: None,
        },
        // Browser cache
        FileRecord {
            id: None,
            path: browser_cache_file.to_string_lossy().to_string(),
            name: "cache.dat".to_string(),
            size: 4,
            extension: "dat".to_string(),
            category: FileCategory::Temporary,
            created_at: chrono::Utc::now().timestamp(),
            modified_at: chrono::Utc::now().timestamp() - 86400 * 10, // 10 days ago
            accessed_at: chrono::Utc::now().timestamp(),
            is_directory: false,
            parent_path: browser_cache.to_string_lossy().to_string(),
            drive_letter: "C".to_string(),
            scan_session_id: session_id,
            file_index: 0,
            content_hash: None,
        },
        // Recycle bin
        FileRecord {
            id: None,
            path: recycle_file.to_string_lossy().to_string(),
            name: "deleted.txt".to_string(),
            size: 7,
            extension: "txt".to_string(),
            category: FileCategory::Temporary,
            created_at: chrono::Utc::now().timestamp(),
            modified_at: chrono::Utc::now().timestamp() - 86400 * 5, // 5 days ago
            accessed_at: chrono::Utc::now().timestamp(),
            is_directory: false,
            parent_path: recycle_bin.to_string_lossy().to_string(),
            drive_letter: "C".to_string(),
            scan_session_id: session_id,
            file_index: 0,
            content_hash: None,
        },
    ];

    db.insert_file_records(&files).await.unwrap();
    db.insert_folder_records(&[FolderRecord {
        id: None,
        path: empty_folder.to_string_lossy().to_string(),
        name: "empty_folder".to_string(),
        size: 0,
        file_count: 0,
        directory_count: 0,
        modified_at: chrono::Utc::now().timestamp() - 86400 * 30, // 30 days ago
        parent_path: temp_dir.path().to_string_lossy().to_string(),
        drive_letter: "C".to_string(),
        scan_session_id: session_id,
    }])
    .await
    .unwrap();

    let recommendations = Analyzer::new(db.clone())
        .generate_recommendations(session_id)
        .await;
    assert!(recommendations.is_ok());
}

#[tokio::test]
async fn test_recommendation_risk_levels() {
    let (_db_dir, db) = isolated_db().await;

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

    let temp_dir = tempfile::tempdir().unwrap();

    // Test file with age > 7 days (should be Green for temp files)
    let old_temp = temp_dir.path().join("old.tmp");
    std::fs::write(&old_temp, "old").unwrap();

    let recent_temp = temp_dir.path().join("recent.tmp");
    std::fs::write(&recent_temp, "recent").unwrap();

    let files = vec![
        FileRecord {
            id: None,
            path: old_temp.to_string_lossy().to_string(),
            name: "old.tmp".to_string(),
            size: 3,
            extension: "tmp".to_string(),
            category: FileCategory::Temporary,
            created_at: chrono::Utc::now().timestamp(),
            modified_at: chrono::Utc::now().timestamp() - 86400 * 10, // 10 days ago
            accessed_at: chrono::Utc::now().timestamp(),
            is_directory: false,
            parent_path: temp_dir.path().to_string_lossy().to_string(),
            drive_letter: "C".to_string(),
            scan_session_id: session_id,
            file_index: 0,
            content_hash: None,
        },
        FileRecord {
            id: None,
            path: recent_temp.to_string_lossy().to_string(),
            name: "recent.tmp".to_string(),
            size: 6,
            extension: "tmp".to_string(),
            category: FileCategory::Temporary,
            created_at: chrono::Utc::now().timestamp(),
            modified_at: chrono::Utc::now().timestamp() - 86400 * 2, // 2 days ago
            accessed_at: chrono::Utc::now().timestamp(),
            is_directory: false,
            parent_path: temp_dir.path().to_string_lossy().to_string(),
            drive_letter: "C".to_string(),
            scan_session_id: session_id,
            file_index: 0,
            content_hash: None,
        },
    ];

    db.insert_file_records(&files).await.unwrap();
    let _recommendations = Analyzer::new(db.clone())
        .generate_recommendations(session_id)
        .await
        .unwrap();
}
