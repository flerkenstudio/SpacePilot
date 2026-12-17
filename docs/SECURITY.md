# SpacePilot Security Architecture

## Overview

SpacePilot is a local-first, offline Windows storage analyzer and cleaner. All filesystem scanning, safety validation, and cleanup execution occur inside the Rust backend (`src-tauri/src/`), gated by `SafetyEngine` and `CleanupEngine`.

---

## Core Security Controls

### 1. Path Canonicalization & `\\?\` Prefix Normalization (`src-tauri/src/safety/mod.rs`)
- Every cleanup and restore target passes through `SafetyEngine::validate_cleanup_path()`.
- Paths are canonicalized via `Path::canonicalize()`.
- On Windows, `canonicalize()` returns verbatim `\\?\C:\...` paths. `normalize_path_for_match()` strips the `\\?\` (and `\\?\UNC\`) prefix and normalizes casing before comparing against `protected_prefixes` and `protected_paths`, preventing prefix-mismatch bypasses.

### 2. Protected System Paths & Filenames
- **Protected Prefixes**: `C:\Windows` (and system subdirectories such as `System32`, `SysWOW64`, `WinSxS`, `Installer`, `config`, `drivers`, `wbem`, `spool`, `ServiceProfiles`, `Microsoft.NET`, `Assembly`, `AppReadiness`, `diagnostics`, `Logs`, `Temp`, `SoftwareDistribution`, `boot`), `C:\Program Files`, `C:\Program Files (x86)`, and `C:\ProgramData`.
- **Protected Bare Filenames (case-insensitive)**: `pagefile.sys`, `hiberfil.sys`, `swapfile.sys`, `NTUSER.DAT*`, and `UsrClass.dat*`.
- **User Excluded Paths**: `SafetyEngine::is_path_excluded()` enforces `UserSettings.excluded_paths` during scanning and cleanup.

### 3. Reparse Point, Symlink & Junction Protection
- `WalkDir` is configured with `follow_links(false)` and `same_file_system(true)`.
- `is_reparse_point()` uses `symlink_metadata()` (which does not follow links) to check `FILE_ATTRIBUTE_REPARSE_POINT` (`0x400`) on Windows.
- `validate_cleanup_path()` checks for reparse points on the target path **and** walks ancestor directory components before canonicalization, as well as checking the canonical path afterward.

### 4. TOCTOU File Identity Verification (`src-tauri/src/cleanup.rs`)
- Before executing Recycle Bin, Quarantine, or Permanent deletion, `CleanupEngine::verify_file_identity()` verifies:
  1. **File Index (Inode)**: Retrieved on Windows via Win32 `GetFileInformationByHandle` (`safety::get_file_index()`).
  2. **Modified Timestamp**: Current filesystem `modified()` timestamp.
  3. **BLAKE3 Content Hash**: Streaming BLAKE3 hash compared against the scan-time `content_hash` when available.
- Any mismatch aborts the operation before deletion.

### 5. File-in-Use Check (`src-tauri/src/safety/mod.rs`)
- `is_in_use()` tests write access on files via `OpenOptions::new().write(true).open(path)` while allowing valid empty directories (`RecommendationType::EmptyFolders`) and handling `NotFound` cleanly.

### 6. Safe Cleanup, Quarantine & Restore
- **Recycle Bin (Default)**: Uses Win32 `SHFileOperationW` with `FO_DELETE | FOF_ALLOWUNDO | FOF_NOCONFIRMATION | FOF_NOERRORUI | FOF_SILENT` and double-null-terminated `pFrom` strings.
- **Quarantine & Restore**:
  - `move_to_quarantine()` builds a safe relative path under `quarantine_dir` (`build_quarantine_relative_path`, converting `C:\...` to `C\...` so it never overwrites `quarantine_dir`) and falls back to `copy` + size verification + `remove_file` across different drive letters.
  - `restore_from_quarantine()` validates `original_path` through `SafetyEngine` before restoring and removes the corresponding `quarantine_records` row from SQLite.
- **Explicit User Confirmation**: Both `SmartCleanup` and `DuplicateFinder` require explicit user selection and honor `settings.confirm_before_cleanup` via confirmation modals. Recommendations are advisory only.

---

## Application & IPC Security

### Content Security Policy (`src-tauri/tauri.conf.json`)
```
default-src 'self'; img-src 'self' asset: http://asset.localhost data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self' ipc: http://ipc.localhost
```

### Tauri Capabilities (`src-tauri/capabilities/default.json`)
Granted permissions for window `main`:
- `core:default`
- `dialog:default`
- `opener:default`
- `shell:default`
- `shell:allow-open`

Unused `fs:allow-write-file`, `fs:allow-remove-file`, `fs:allow-remove-dir`, `fs:allow-rename-file`, and `shell:allow-execute` permissions are not granted.

---

## Local Data & Privacy Guarantees

- **Zero Network Communication**: No HTTP client crates (`reqwest`, `ureq`, etc.) in `Cargo.toml`; no telemetry, analytics, accounts, or auto-updaters.
- **Local-Only SQLite Storage**: Data is stored locally in `%APPDATA%\SpacePilot\spacepilot.db` using SQLite WAL mode with parameterized SQLx queries. **Note**: The SQLite database is stored locally on the user's device and is **not encrypted at rest**.
- **No Auto-Elevation**: SpacePilot never requests UAC/administrator elevation.
