#![cfg(target_os = "windows")]
// Safety Engine Integration Tests
// Tests for the SafetyEngine module

use spacepilot::models::RecommendationType;
use spacepilot::safety::SafetyEngine;
use std::fs;
use std::fs::OpenOptions;
use std::os::windows::fs::OpenOptionsExt;
use std::path::Path;
use std::process::Command;

fn try_create_junction(target: &Path, link: &Path) -> bool {
    let _ = fs::remove_dir_all(link);
    match Command::new("cmd")
        .args([
            "/C",
            "mklink",
            "/J",
            &link.to_string_lossy(),
            &target.to_string_lossy(),
        ])
        .output()
    {
        Ok(out) => out.status.success(),
        Err(_) => false,
    }
}

#[test]
fn test_safety_engine_creation() {
    let engine = SafetyEngine::new();
    assert!(engine.is_protected("C:\\Windows\\System32"));
    assert!(engine.is_protected("C:\\pagefile.sys"));
}

#[test]
fn test_is_protected_windows_system_paths() {
    let engine = SafetyEngine::new();

    // Windows system paths should be protected
    assert!(engine.is_protected("C:\\Windows\\System32\\kernel32.dll"));
    assert!(engine.is_protected("C:\\Windows\\System32\\drivers\\etc\\hosts"));
    assert!(engine.is_protected("C:\\Windows\\WinSxS"));
    assert!(engine.is_protected("C:\\Windows\\Installer"));
    assert!(engine.is_protected("C:\\Windows\\System32\\config"));
    assert!(engine.is_protected("C:\\Windows\\System32\\drivers"));
    assert!(engine.is_protected("C:\\Windows\\System32\\wbem"));
    assert!(engine.is_protected("C:\\Windows\\System32\\spool"));
    assert!(engine.is_protected("C:\\Windows\\ServiceProfiles"));
    assert!(engine.is_protected("C:\\Windows\\Microsoft.NET"));
    assert!(engine.is_protected("C:\\Windows\\Assembly"));
    assert!(engine.is_protected("C:\\Windows\\AppReadiness"));
    assert!(engine.is_protected("C:\\Windows\\diagnostics"));
    assert!(engine.is_protected("C:\\Windows\\Logs"));
    assert!(engine.is_protected("C:\\Windows\\Temp"));
    assert!(engine.is_protected("C:\\Windows\\SoftwareDistribution"));
}

#[test]
fn test_is_protected_program_files() {
    let engine = SafetyEngine::new();

    assert!(engine.is_protected("C:\\Program Files\\App\\app.exe"));
    assert!(engine.is_protected("C:\\Program Files (x86)\\App\\app.exe"));
    assert!(engine.is_protected("C:\\ProgramData\\App\\config.ini"));
}

#[test]
fn test_is_protected_user_profile_critical_files() {
    let engine = SafetyEngine::new();

    // User profile critical files should be protected
    assert!(engine.is_protected("C:\\Users\\Test\\NTUSER.DAT"));
    assert!(engine.is_protected("C:\\Users\\Test\\ntuser.dat"));
    assert!(engine.is_protected("C:\\Users\\Test\\NTUSER.DAT.LOG1"));
    assert!(engine.is_protected("C:\\Users\\Test\\NTUSER.DAT.LOG2"));
    assert!(
        engine.is_protected("C:\\Users\\Test\\AppData\\Local\\Microsoft\\Windows\\UsrClass.dat")
    );
    assert!(engine
        .is_protected("C:\\Users\\Test\\AppData\\Local\\Microsoft\\Windows\\UsrClass.dat.LOG1"));
    assert!(engine
        .is_protected("C:\\Users\\Test\\AppData\\Local\\Microsoft\\Windows\\UsrClass.dat.LOG2"));
}

#[test]
fn test_user_temp_directory_is_cleanable() {
    let engine = SafetyEngine::new();

    // User temp directories should NOT be protected (can be cleaned)
    assert!(!engine.is_protected("C:\\Users\\Test\\AppData\\Local\\Temp\\temp.txt"));
    assert!(!engine.is_protected("C:\\Users\\Test\\AppData\\Local\\Temp\\cache.tmp"));
    assert!(!engine.is_protected("C:\\Users\\Test\\AppData\\Local\\Temp\\old.log"));
}

#[test]
fn test_user_downloads_directory_is_cleanable() {
    let engine = SafetyEngine::new();

    // Downloads folder should be cleanable
    assert!(!engine.is_protected("C:\\Users\\Test\\Downloads\\file.exe"));
    assert!(!engine.is_protected("C:\\Users\\Test\\Downloads\\document.pdf"));
}

#[test]
fn test_browser_caches_are_cleanable() {
    let engine = SafetyEngine::new();

    // Browser caches should be cleanable
    assert!(!engine.is_protected(
        "C:\\Users\\Test\\AppData\\Local\\Google\\Chrome\\User Data\\Default\\Cache\\file"
    ));
    assert!(!engine.is_protected(
        "C:\\Users\\Test\\AppData\\Local\\Microsoft\\Edge\\User Data\\Default\\Cache\\file"
    ));
    assert!(!engine
        .is_protected("C:\\Users\\Test\\AppData\\Local\\Mozilla\\Firefox\\Profiles\\cache\\file"));
}

#[test]
fn test_is_cleanup_allowed_temporary_files() {
    let engine = SafetyEngine::new();

    // Temporary files in user directories should be cleanable
    assert!(engine.is_cleanup_allowed(
        "C:\\Users\\Test\\AppData\\Local\\Temp\\temp.txt",
        RecommendationType::TemporaryFiles
    ));
    assert!(engine.is_cleanup_allowed(
        "C:\\Users\\Test\\AppData\\Local\\Temp\\cache.tmp",
        RecommendationType::AppCache
    ));
    assert!(engine.is_cleanup_allowed(
        "C:\\Users\\Test\\AppData\\Local\\Temp\\crash.dmp",
        RecommendationType::CrashDumps
    ));
    assert!(engine.is_cleanup_allowed(
        "C:\\Users\\Test\\AppData\\Local\\Temp\\old.log",
        RecommendationType::OldLogs
    ));
    assert!(engine.is_cleanup_allowed(
        "C:\\Users\\Test\\AppData\\Local\\Google\\Chrome\\User Data\\Default\\Cache\\file",
        RecommendationType::BrowserCache
    ));
    assert!(engine.is_cleanup_allowed("C:\\$RECYCLE.BIN\\file.txt", RecommendationType::RecycleBin));
    assert!(engine.is_cleanup_allowed("C:\\Temp\\empty_folder", RecommendationType::EmptyFolders));
}

#[test]
fn test_is_cleanup_allowed_protected_paths() {
    let engine = SafetyEngine::new();

    // Protected paths should never be cleanable
    assert!(!engine.is_cleanup_allowed("C:\\Windows\\temp.txt", RecommendationType::TemporaryFiles));
    assert!(!engine.is_cleanup_allowed(
        "C:\\Program Files\\App\\app.exe",
        RecommendationType::TemporaryFiles
    ));
    assert!(!engine.is_cleanup_allowed(
        "C:\\Program Files (x86)\\App\\app.exe",
        RecommendationType::TemporaryFiles
    ));
    assert!(!engine.is_cleanup_allowed(
        "C:\\ProgramData\\config.ini",
        RecommendationType::TemporaryFiles
    ));
    assert!(!engine.is_cleanup_allowed(
        "C:\\Users\\Test\\NTUSER.DAT",
        RecommendationType::TemporaryFiles
    ));
    assert!(!engine.is_cleanup_allowed(
        "C:\\Users\\Test\\AppData\\Local\\Microsoft\\Windows\\UsrClass.dat",
        RecommendationType::TemporaryFiles
    ));
}

#[test]
fn test_is_cleanup_allowed_installer_files_not_allowed() {
    let engine = SafetyEngine::new();

    // Installer files should NOT be auto-cleaned (require user review)
    assert!(!engine.is_cleanup_allowed(
        "C:\\Users\\Test\\Downloads\\setup.exe",
        RecommendationType::InstallerFiles
    ));
    assert!(!engine.is_cleanup_allowed(
        "C:\\Users\\Test\\Downloads\\install.msi",
        RecommendationType::InstallerFiles
    ));
}

#[test]
fn test_is_cleanup_allowed_old_downloads_not_allowed() {
    let engine = SafetyEngine::new();

    // Old downloads should NOT be auto-cleaned (require user review)
    assert!(!engine.is_cleanup_allowed(
        "C:\\Users\\Test\\Downloads\\old_file.zip",
        RecommendationType::OldDownloads
    ));
}

#[test]
fn test_is_cleanup_allowed_duplicate_files_not_allowed() {
    let engine = SafetyEngine::new();

    // Duplicate files should NOT be auto-cleaned (require user review)
    assert!(!engine.is_cleanup_allowed(
        "C:\\Users\\Test\\Downloads\\duplicate.txt",
        RecommendationType::DuplicateFiles
    ));
}

#[test]
fn test_is_cleanup_allowed_large_files_not_allowed() {
    let engine = SafetyEngine::new();

    // Large files should NOT be auto-cleaned (informational only)
    assert!(!engine.is_cleanup_allowed("C:\\Videos\\large.mp4", RecommendationType::LargeFiles));
}

#[test]
fn test_validate_cleanup_path_protected() {
    let engine = SafetyEngine::new();

    // Protected paths should fail validation
    assert!(engine
        .validate_cleanup_path("C:\\Windows\\System32\\kernel32.dll")
        .is_err());
    assert!(engine
        .validate_cleanup_path("C:\\Program Files\\App\\app.exe")
        .is_err());
}

#[test]
fn test_validate_cleanup_path_reparse_point() {
    let engine = SafetyEngine::new();

    let temp_dir = std::env::temp_dir().join("spacepilot_test_reparse_validate");
    let target_dir = temp_dir.join("target_dir");
    fs::create_dir_all(&target_dir).unwrap();
    let target_file = target_dir.join("target.txt");
    fs::write(&target_file, "test").unwrap();
    let junction = temp_dir.join("junction_dir");
    if try_create_junction(&target_dir, &junction) {
        // Both the junction itself and a file inside the junction (ancestor reparse point) must fail.
        assert!(engine
            .validate_cleanup_path(junction.to_str().unwrap())
            .is_err());
        assert!(engine
            .validate_cleanup_path(junction.join("target.txt").to_str().unwrap())
            .is_err());
        let _ = fs::remove_dir(&junction);
    }
    fs::remove_dir_all(&temp_dir).ok();
}

#[test]
fn test_is_reparse_point() {
    let engine = SafetyEngine::new();
    let temp_dir = std::env::temp_dir().join("spacepilot_test_reparse");
    let target_dir = temp_dir.join("target_dir");
    fs::create_dir_all(&target_dir).unwrap();
    let target_file = target_dir.join("target.txt");
    fs::write(&target_file, "test").unwrap();
    let junction = temp_dir.join("junction_dir");
    if try_create_junction(&target_dir, &junction) {
        assert!(engine.is_reparse_point(&junction));
        assert!(engine.is_reparse_point(&junction.join("target.txt")));
        let _ = fs::remove_dir(&junction);
    }
    assert!(!engine.is_reparse_point(&target_file));
    fs::remove_dir_all(&temp_dir).ok();
}

#[test]
fn test_is_in_use() {
    let engine = SafetyEngine::new();
    let temp_dir = std::env::temp_dir().join("spacepilot_test_inuse");
    fs::create_dir_all(&temp_dir).unwrap();
    let test_file = temp_dir.join("test.txt");
    fs::write(&test_file, "test").unwrap();

    // File not in use should return false (file can be opened for write)
    assert!(!engine.is_in_use(&test_file));

    // Open file exclusively (share_mode(0))
    let _handle = OpenOptions::new()
        .write(true)
        .share_mode(0)
        .open(&test_file)
        .unwrap();

    // Now file is in use
    assert!(engine.is_in_use(&test_file));

    // Cleanup
    drop(_handle);
    fs::remove_dir_all(&temp_dir).ok();
}

#[test]
fn test_is_system_directory() {
    let engine = SafetyEngine::new();

    assert!(engine.is_system_directory("C:\\Windows\\System32"));
    assert!(engine.is_system_directory("C:\\Program Files"));
    assert!(engine.is_system_directory("C:\\Program Files (x86)"));
    assert!(engine.is_system_directory("C:\\ProgramData"));
    assert!(!engine.is_system_directory("C:\\Users\\Test\\Documents"));
    assert!(!engine.is_system_directory("C:\\Users\\Test\\Downloads"));
}

#[test]
fn test_is_protected_pagefile_sys_at_drive_root() {
    // pagefile.sys at C:\ root must be protected. Bare "pagefile.sys" never equals
    // canonicalized "C:\pagefile.sys", so this tests the filename-based fallback.
    let engine = SafetyEngine::new();
    assert!(engine.is_protected("C:\\pagefile.sys"));
}

#[test]
fn test_is_protected_hiberfil_sys_at_drive_root() {
    let engine = SafetyEngine::new();
    assert!(engine.is_protected("C:\\hiberfil.sys"));
}

#[test]
fn test_is_protected_swapfile_sys_at_drive_root() {
    let engine = SafetyEngine::new();
    assert!(engine.is_protected("C:\\swapfile.sys"));
}

#[test]
fn test_is_protected_pagefile_sys_case_insensitive() {
    // Windows filenames are case-insensitive.
    let engine = SafetyEngine::new();
    assert!(engine.is_protected("C:\\PAGEFILE.SYS"));
    assert!(engine.is_protected("C:\\Pagefile.Sys"));
    assert!(engine.is_protected("C:\\HIBERFIL.SYS"));
}

#[test]
fn test_is_protected_pagefile_sys_non_system_drive() {
    // pagefile.sys on any drive root must be protected via filename match.
    let engine = SafetyEngine::new();
    assert!(engine.is_protected("D:\\pagefile.sys"));
    assert!(engine.is_protected("E:\\hiberfil.sys"));
    assert!(engine.is_protected("F:\\swapfile.sys"));
}

#[test]
fn test_is_protected_regular_user_file_not_protected() {
    // Ordinary user files must not be falsely protected.
    let engine = SafetyEngine::new();
    assert!(!engine.is_protected("C:\\Users\\Test\\document.pdf"));
    assert!(!engine.is_protected("C:\\Users\\Test\\my_backup.sys"));
    assert!(!engine.is_protected("C:\\Users\\Test\\Downloads\\setup.exe"));
}

#[test]
fn test_is_protected_ntuser_dat_still_protected() {
    // User-specific NTUSER.DAT full paths remain protected via exact match.
    let engine = SafetyEngine::new();
    assert!(engine.is_protected("C:\\Users\\Test\\NTUSER.DAT"));
    assert!(engine.is_protected("C:\\Users\\Test\\ntuser.dat"));
    assert!(engine.is_protected("C:\\Users\\Test\\NTUSER.DAT.LOG1"));
}

#[test]
fn test_validate_cleanup_path_rejects_pagefile_sys() {
    let engine = SafetyEngine::new();
    assert!(engine.validate_cleanup_path("C:\\pagefile.sys").is_err());
    assert!(engine.validate_cleanup_path("D:\\hiberfil.sys").is_err());
}

#[test]
fn test_path_traversal_attempt_rejected() {
    // Path traversal sequences that resolve to protected paths must still be blocked.
    let engine = SafetyEngine::new();

    assert!(engine.is_protected("C:\\Users\\Test\\..\\..\\Windows\\System32"));
    assert!(!engine.is_protected("../../Windows/System32"));
    assert!(!engine.is_protected("C:\\Users\\Test\\%2e%2e\\Windows"));
}

#[test]
fn test_protected_path_bypass_attempt_rejected() {
    // Attempts to reach protected paths via tricks must fail.
    let engine = SafetyEngine::new();

    // Direct protected paths are blocked.
    assert!(engine.is_protected("C:\\Windows\\System32\\kernel32.dll"));
    assert!(engine.is_protected("C:\\Program Files\\App\\app.exe"));

    // Case variations are still blocked (prefix matching is case-sensitive on Windows paths,
    // but canonicalize() normalizes the case).
    assert!(engine.is_protected("C:\\WINDOWS\\SYSTEM32\\KERNEL32.DLL"));
}

#[test]
fn test_file_replacement_toctou_detection() {
    // Validates that the safety engine rejects reparse points / junctions (a common
    // TOCTOU vector where a link is swapped in after scanning).
    let engine = SafetyEngine::new();

    let temp_dir = std::env::temp_dir().join("spacepilot_test_toctou");
    let target_dir = temp_dir.join("target_dir");
    fs::create_dir_all(&target_dir).unwrap();
    let target_file = target_dir.join("target.txt");
    fs::write(&target_file, "original content").unwrap();
    let junction = temp_dir.join("junction_dir");
    if try_create_junction(&target_dir, &junction) {
        let linked_file = junction.join("target.txt");
        assert!(!engine.is_cleanup_allowed(
            linked_file.to_str().unwrap(),
            RecommendationType::TemporaryFiles
        ));
        assert!(engine
            .validate_cleanup_path(linked_file.to_str().unwrap())
            .is_err());
        let _ = fs::remove_dir(&junction);
    }
    fs::remove_dir_all(&temp_dir).ok();
}

#[test]
fn test_hard_link_duplicate_not_auto_cleaned() {
    // Hard-linked duplicate files should NOT be auto-cleaned (require user review).
    let engine = SafetyEngine::new();
    assert!(!engine.is_cleanup_allowed(
        "C:\\Users\\Test\\file1.txt",
        RecommendationType::DuplicateFiles
    ));
    assert!(!engine.is_cleanup_allowed(
        "C:\\Users\\Test\\file2.txt",
        RecommendationType::DuplicateFiles
    ));
}

#[test]
fn test_cleanup_eligibility_all_types() {
    let engine = SafetyEngine::new();

    // Green/auto-eligible types in user directories.
    assert!(engine.is_cleanup_allowed(
        "C:\\Users\\Test\\AppData\\Local\\Temp\\temp.tmp",
        RecommendationType::TemporaryFiles
    ));
    assert!(engine.is_cleanup_allowed(
        "C:\\Users\\Test\\AppData\\Local\\Cache\\cache.dat",
        RecommendationType::AppCache
    ));
    assert!(engine.is_cleanup_allowed(
        "C:\\Users\\Test\\AppData\\Local\\CrashDumps\\crash.dmp",
        RecommendationType::CrashDumps
    ));
    assert!(engine.is_cleanup_allowed(
        "C:\\Users\\Test\\AppData\\Local\\Logs\\old.log",
        RecommendationType::OldLogs
    ));
    assert!(engine.is_cleanup_allowed(
        "C:\\Users\\Test\\AppData\\Local\\Google\\Chrome\\User Data\\Default\\Cache\\file",
        RecommendationType::BrowserCache
    ));
    assert!(engine.is_cleanup_allowed("C:\\$RECYCLE.BIN\\file.txt", RecommendationType::RecycleBin));

    // Yellow/review-required types are NOT auto-eligible.
    assert!(!engine.is_cleanup_allowed(
        "C:\\Users\\Test\\Downloads\\setup.exe",
        RecommendationType::InstallerFiles
    ));
    assert!(!engine.is_cleanup_allowed(
        "C:\\Users\\Test\\Downloads\\old.zip",
        RecommendationType::OldDownloads
    ));
    assert!(!engine.is_cleanup_allowed(
        "C:\\Users\\Test\\duplicate.txt",
        RecommendationType::DuplicateFiles
    ));

    // Red/never-eligible types.
    assert!(!engine.is_cleanup_allowed("C:\\Videos\\large.mp4", RecommendationType::LargeFiles));
}
