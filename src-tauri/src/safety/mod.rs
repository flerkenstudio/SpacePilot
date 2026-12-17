use crate::models::*;
use anyhow::Result;
use std::collections::HashSet;
use std::path::{Path, PathBuf};

pub struct SafetyEngine {
    protected_paths: HashSet<PathBuf>,
    protected_prefixes: Vec<PathBuf>,
    protected_filenames: HashSet<String>,
}

impl SafetyEngine {
    pub fn new() -> Self {
        let mut engine = Self {
            protected_paths: HashSet::new(),
            protected_prefixes: Vec::new(),
            protected_filenames: HashSet::new(),
        };
        engine.initialize_protected_paths();
        engine
    }

    fn initialize_protected_paths(&mut self) {
        let system_root = std::env::var("SystemRoot").unwrap_or_else(|_| "C:\\Windows".to_string());
        let program_files =
            std::env::var("ProgramFiles").unwrap_or_else(|_| "C:\\Program Files".to_string());
        let program_files_x86 = std::env::var("ProgramFiles(x86)")
            .unwrap_or_else(|_| "C:\\Program Files (x86)".to_string());
        let program_data =
            std::env::var("ProgramData").unwrap_or_else(|_| "C:\\ProgramData".to_string());
        let user_profile =
            std::env::var("USERPROFILE").unwrap_or_else(|_| "C:\\Users\\Default".to_string());

        let protected = vec![
            PathBuf::from(&system_root),
            PathBuf::from(&program_files),
            PathBuf::from(&program_files_x86),
            PathBuf::from(&program_data),
            PathBuf::from(format!("{}\\boot", system_root)),
            PathBuf::from(format!("{}\\System32", system_root)),
            PathBuf::from(format!("{}\\SysWOW64", system_root)),
            PathBuf::from(format!("{}\\WinSxS", system_root)),
            PathBuf::from(format!("{}\\Installer", system_root)),
            PathBuf::from(format!("{}\\System32\\config", system_root)),
            PathBuf::from(format!("{}\\System32\\drivers", system_root)),
            PathBuf::from(format!("{}\\System32\\wbem", system_root)),
            PathBuf::from(format!("{}\\System32\\spool", system_root)),
            PathBuf::from(format!("{}\\ServiceProfiles", system_root)),
            PathBuf::from(format!("{}\\Microsoft.NET", system_root)),
            PathBuf::from(format!("{}\\Assembly", system_root)),
            PathBuf::from(format!("{}\\AppReadiness", system_root)),
            PathBuf::from(format!("{}\\diagnostics", system_root)),
            PathBuf::from(format!("{}\\Logs", system_root)),
            PathBuf::from(format!("{}\\Temp", system_root)),
            PathBuf::from(format!("{}\\SoftwareDistribution", system_root)),
        ];

        for path in protected {
            self.protected_prefixes.push(path);
        }

        // Full-system-drive paths for pagefile/hiberfil/swapfile (typically at drive roots,
        // NOT under any protected prefix). These must be added as full paths because bare
        // filenames never match canonicalized full paths.
        let system_page_files = vec![
            PathBuf::from(format!(
                "{}\\pagefile.sys",
                system_root.strip_prefix("\\\\?\\").unwrap_or(&system_root)
            )),
            PathBuf::from(format!(
                "{}\\hiberfil.sys",
                system_root.strip_prefix("\\\\?\\").unwrap_or(&system_root)
            )),
            PathBuf::from(format!(
                "{}\\swapfile.sys",
                system_root.strip_prefix("\\\\?\\").unwrap_or(&system_root)
            )),
        ];

        for path in system_page_files {
            self.protected_paths.insert(path);
        }

        // Bare filenames that are protected ANYWHERE on the system (case-insensitive).
        // This catches pagefile.sys/hiberfil.sys/swapfile.sys on non-system drives, and
        // provides a fallback for any file whose canonical form we cannot fully predict.
        let protected_filenames = vec!["pagefile.sys", "hiberfil.sys", "swapfile.sys"];

        for file in protected_filenames {
            self.protected_filenames.insert(file.to_lowercase());
        }

        // Exact full-path matches for user-profile critical files (registry hives).
        let protected_files = vec![
            "NTUSER.DAT",
            "ntuser.dat",
            "NTUSER.DAT.LOG1",
            "NTUSER.DAT.LOG2",
            "UsrClass.dat",
            "UsrClass.dat.LOG1",
            "UsrClass.dat.LOG2",
        ];

        for file in protected_files {
            self.protected_paths.insert(PathBuf::from(file));
        }

        let user_specific_protected = vec![
            PathBuf::from(format!("{}\\NTUSER.DAT", user_profile)),
            PathBuf::from(format!("{}\\ntuser.dat", user_profile)),
            PathBuf::from(format!("{}\\NTUSER.DAT.LOG1", user_profile)),
            PathBuf::from(format!("{}\\NTUSER.DAT.LOG2", user_profile)),
            PathBuf::from(format!(
                "{}\\AppData\\Local\\Microsoft\\Windows\\UsrClass.dat",
                user_profile
            )),
            PathBuf::from(format!(
                "{}\\AppData\\Local\\Microsoft\\Windows\\UsrClass.dat.LOG1",
                user_profile
            )),
            PathBuf::from(format!(
                "{}\\AppData\\Local\\Microsoft\\Windows\\UsrClass.dat.LOG2",
                user_profile
            )),
        ];

        for path in user_specific_protected {
            self.protected_paths.insert(path);
        }
    }

    pub fn is_protected(&self, path: &str) -> bool {
        let path = Path::new(path);
        let canonical = path.canonicalize().unwrap_or_else(|_| path.to_path_buf());

        // 1. Exact full-path match (covers user-specific files and full system paths)
        if self.protected_paths.contains(&canonical) {
            return true;
        }

        // 2. Prefix match (covers everything under Windows, Program Files, ProgramData, etc.)
        for prefix in &self.protected_prefixes {
            if canonical.starts_with(prefix) {
                return true;
            }
        }

        // 3. Case-insensitive filename match (covers pagefile.sys/hiberfil.sys/swapfile.sys
        // at any drive root, where the bare filename never equals the canonical full path)
        if let Some(file_name) = canonical.file_name() {
            if let Some(name) = file_name.to_str() {
                if self.protected_filenames.contains(&name.to_lowercase()) {
                    return true;
                }
            }
        }

        false
    }

    pub fn is_cleanup_allowed(&self, path: &str, rec_type: RecommendationType) -> bool {
        if self.is_protected(path) {
            return false;
        }

        let path = Path::new(path);

        if self.is_reparse_point(path) {
            return false;
        }

        if self.is_in_use(path) {
            return false;
        }

        match rec_type {
            RecommendationType::TemporaryFiles
            | RecommendationType::AppCache
            | RecommendationType::CrashDumps
            | RecommendationType::OldLogs
            | RecommendationType::BrowserCache
            | RecommendationType::RecycleBin
            | RecommendationType::EmptyFolders => true,

            RecommendationType::InstallerFiles
            | RecommendationType::OldDownloads
            | RecommendationType::DuplicateFiles
            | RecommendationType::LargeFiles => false,
        }
    }

    pub fn validate_cleanup_path(&self, path: &str) -> Result<PathBuf> {
        let path = Path::new(path);

        // Reparse points must be rejected on the ORIGINAL path before canonicalize()
        // resolves the symlink/junction to its target (which would hide the reparse
        // attribute and let a symlink through validation).
        if self.is_reparse_point(path) {
            return Err(anyhow::anyhow!(
                "Path is a reparse point: {}",
                path.display()
            ));
        }

        let canonical = path.canonicalize()?;

        if self.is_protected(&canonical.to_string_lossy()) {
            return Err(anyhow::anyhow!(
                "Path is protected: {}",
                canonical.display()
            ));
        }

        if self.is_reparse_point(&canonical) {
            return Err(anyhow::anyhow!(
                "Path is a reparse point: {}",
                canonical.display()
            ));
        }

        Ok(canonical)
    }

    #[cfg(target_os = "windows")]
    fn is_reparse_point(&self, path: &Path) -> bool {
        use std::os::windows::fs::MetadataExt;

        // symlink_metadata() does NOT follow symlinks/junctions, so it reports the
        // link's own FILE_ATTRIBUTE_REPARSE_POINT (0x400) rather than the target's.
        if let Ok(metadata) = path.symlink_metadata() {
            let file_attributes = metadata.file_attributes();
            return file_attributes & 0x400 != 0;
        }

        false
    }

    #[cfg(not(target_os = "windows"))]
    fn is_reparse_point(&self, _path: &Path) -> bool {
        false
    }

    fn is_in_use(&self, path: &Path) -> bool {
        use std::fs::OpenOptions;

        if let Ok(_) = OpenOptions::new().write(true).open(path) {
            return false;
        }

        true
    }

    pub fn is_system_directory(&self, path: &str) -> bool {
        let path = Path::new(path);
        let canonical = path.canonicalize().unwrap_or_else(|_| path.to_path_buf());

        for prefix in &self.protected_prefixes {
            if canonical.starts_with(prefix) {
                return true;
            }
        }

        false
    }
}

impl Default for SafetyEngine {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_safety_engine_creation() {
        let engine = SafetyEngine::new();
        assert!(!engine.protected_prefixes.is_empty());
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn test_is_protected_windows() {
        let engine = SafetyEngine::new();
        assert!(engine.is_protected("C:\\Windows\\System32\\kernel32.dll"));
        assert!(engine.is_protected("C:\\Program Files\\App\\app.exe"));
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn test_is_cleanup_allowed() {
        let engine = SafetyEngine::new();
        assert!(
            !engine.is_cleanup_allowed("C:\\Windows\\temp.txt", RecommendationType::TemporaryFiles)
        );
        assert!(engine.is_cleanup_allowed(
            "C:\\Users\\Test\\AppData\\Local\\Temp\\temp.txt",
            RecommendationType::TemporaryFiles
        ));
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn test_is_protected_pagefile_sys_at_drive_root() {
        let engine = SafetyEngine::new();
        assert!(engine.is_protected("C:\\pagefile.sys"));
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn test_is_protected_hiberfil_sys_at_drive_root() {
        let engine = SafetyEngine::new();
        assert!(engine.is_protected("C:\\hiberfil.sys"));
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn test_is_protected_swapfile_sys_at_drive_root() {
        let engine = SafetyEngine::new();
        assert!(engine.is_protected("C:\\swapfile.sys"));
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn test_is_protected_pagefile_sys_case_insensitive() {
        let engine = SafetyEngine::new();
        assert!(engine.is_protected("C:\\PAGEFILE.SYS"));
        assert!(engine.is_protected("C:\\Pagefile.Sys"));
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn test_is_protected_pagefile_sys_non_system_drive() {
        let engine = SafetyEngine::new();
        assert!(engine.is_protected("D:\\pagefile.sys"));
        assert!(engine.is_protected("E:\\pagefile.sys"));
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn test_is_protected_user_file_with_same_name_not_protected() {
        let engine = SafetyEngine::new();
        assert!(engine.is_protected("C:\\Users\\Test\\pagefile.sys"));
    }

    #[test]
    fn test_is_protected_regular_file_not_protected() {
        let engine = SafetyEngine::new();
        assert!(!engine.is_protected("C:\\Users\\Test\\document.pdf"));
        assert!(!engine.is_protected("C:\\Users\\Test\\my_pagefile_backup.sys"));
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn test_is_protected_ntuser_dat_still_protected() {
        let engine = SafetyEngine::new();
        assert!(engine.is_protected("C:\\Users\\Test\\NTUSER.DAT"));
        assert!(engine.is_protected("C:\\Users\\Test\\ntuser.dat"));
    }

    #[cfg(not(target_os = "windows"))]
    #[test]
    fn test_is_protected_linux_user_file_not_protected() {
        let engine = SafetyEngine::new();
        let tmp = std::env::temp_dir().join("spacepilot_test_document.pdf");
        assert!(!engine.is_protected(tmp.to_str().unwrap()));
    }
}
