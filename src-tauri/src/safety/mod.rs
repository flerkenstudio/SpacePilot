use crate::models::*;
use anyhow::Result;
use std::path::{Path, PathBuf};
use std::collections::HashSet;

pub struct SafetyEngine {
    protected_paths: HashSet<PathBuf>,
    protected_prefixes: Vec<PathBuf>,
}

impl SafetyEngine {
    pub fn new() -> Self {
        let mut engine = Self {
            protected_paths: HashSet::new(),
            protected_prefixes: Vec::new(),
        };
        engine.initialize_protected_paths();
        engine
    }
    
    fn initialize_protected_paths(&mut self) {
        let system_root = std::env::var("SystemRoot").unwrap_or_else(|_| "C:\\Windows".to_string());
        let program_files = std::env::var("ProgramFiles").unwrap_or_else(|_| "C:\\Program Files".to_string());
        let program_files_x86 = std::env::var("ProgramFiles(x86)").unwrap_or_else(|_| "C:\\Program Files (x86)".to_string());
        let program_data = std::env::var("ProgramData").unwrap_or_else(|_| "C:\\ProgramData".to_string());
        let user_profile = std::env::var("USERPROFILE").unwrap_or_else(|_| "C:\\Users\\Default".to_string());
        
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
            PathBuf::from(format!("{}\\NTUSER.DAT", user_profile)),
            PathBuf::from(format!("{}\\ntuser.dat", user_profile)),
            PathBuf::from(format!("{}\\NTUSER.DAT.LOG1", user_profile)),
            PathBuf::from(format!("{}\\NTUSER.DAT.LOG2", user_profile)),
        ];
        
        for path in protected {
            self.protected_prefixes.push(path);
        }
        
        let protected_files = vec![
            "pagefile.sys",
            "hiberfil.sys",
            "swapfile.sys",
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
        
        let user_profile = std::env::var("USERPROFILE").unwrap_or_else(|_| "C:\\Users\\Default".to_string());
        let app_data = std::env::var("APPDATA").unwrap_or_else(|_| format!("{}\\AppData\\Roaming", user_profile));
        let local_app_data = std::env::var("LOCALAPPDATA").unwrap_or_else(|_| format!("{}\\AppData\\Local", user_profile));
        
        let user_specific_protected = vec![
            PathBuf::from(format!("{}\\NTUSER.DAT", user_profile)),
            PathBuf::from(format!("{}\\ntuser.dat", user_profile)),
            PathBuf::from(format!("{}\\NTUSER.DAT.LOG1", user_profile)),
            PathBuf::from(format!("{}\\NTUSER.DAT.LOG2", user_profile)),
            PathBuf::from(format!("{}\\AppData\\Local\\Microsoft\\Windows\\UsrClass.dat", user_profile)),
            PathBuf::from(format!("{}\\AppData\\Local\\Microsoft\\Windows\\UsrClass.dat.LOG1", user_profile)),
            PathBuf::from(format!("{}\\AppData\\Local\\Microsoft\\Windows\\UsrClass.dat.LOG2", user_profile)),
        ];
        
        for path in user_specific_protected {
            self.protected_paths.insert(path);
        }
    }
    
    pub fn is_protected(&self, path: &str) -> bool {
        let path = Path::new(path);
        let canonical = path.canonicalize().unwrap_or_else(|_| path.to_path_buf());
        
        if self.protected_paths.contains(&canonical) {
            return true;
        }
        
        for prefix in &self.protected_prefixes {
            if canonical.starts_with(prefix) {
                return true;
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
        let canonical = path.canonicalize()?;
        
        if self.is_protected(&canonical.to_string_lossy()) {
            return Err(anyhow::anyhow!("Path is protected: {}", canonical.display()));
        }
        
        if self.is_reparse_point(&canonical) {
            return Err(anyhow::anyhow!("Path is a reparse point: {}", canonical.display()));
        }
        
        Ok(canonical)
    }
    
    fn is_reparse_point(&self, path: &Path) -> bool {
        use std::os::windows::fs::MetadataExt;
        
        if let Ok(metadata) = path.metadata() {
            let file_attributes = metadata.file_attributes();
            return file_attributes & 0x400 != 0;
        }
        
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
    
    #[test]
    fn test_is_protected_windows() {
        let engine = SafetyEngine::new();
        assert!(engine.is_protected("C:\\Windows\\System32\\kernel32.dll"));
        assert!(engine.is_protected("C:\\Program Files\\App\\app.exe"));
    }
    
    #[test]
    fn test_is_cleanup_allowed() {
        let engine = SafetyEngine::new();
        assert!(!engine.is_cleanup_allowed("C:\\Windows\\temp.txt", RecommendationType::TemporaryFiles));
        assert!(engine.is_cleanup_allowed("C:\\Users\\Test\\AppData\\Local\\Temp\\temp.txt", RecommendationType::TemporaryFiles));
    }
}