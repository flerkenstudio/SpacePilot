# SpacePilot - Security Audit Report

**Date**: 2026-12-16  
**Version**: 1.0.0 (pre-release) → 2.0.0-dev  
**Auditor**: Security Review (final verification session)  
**Status**: Pre-production, build blocked by Windows Code Integrity policy (confirmed on 3 machines)

---

## Executive Summary

SpacePilot implements a defense-in-depth safety architecture for filesystem cleanup operations. Multiple layers protect against path traversal, reparse point attacks, TOCTOU file replacement, and cleanup of protected system paths. Critical safety fixes (BLAKE3 content-hash TOCTOU protection, hard-link-aware duplicate detection, reparse-point detection, restricted protected paths, SQLite WAL mode) have been implemented and verified in source code.

**Overall Security Readiness**: High for design; unverified at runtime due to AppLocker build blockage preventing execution of integration/security tests.

---

## 1. Path Validation & Canonicalization

### Implementation (`src-tauri/src/safety/mod.rs`)

All cleanup operations pass through `validate_cleanup_path()` which:

1. Canonicalizes the path via `Path::canonicalize()`
2. Checks against protected prefixes (system directories)
3. Checks against protected files (registry hives, pagefiles)
4. Checks for reparse point attributes (`FILE_ATTRIBUTE_REPARSE_POINT`, 0x400)
5. Returns the validated canonical path or an error

### Status: ✅ VERIFIED IN SOURCE

Canonicalization is applied before every cleanup method (`move_to_recycle_bin`, `move_to_quarantine`, `delete_permanently`) in `src-tauri/src/cleanup.rs`.

---

## 2. Protected Paths

### Current Protected Prefixes (`safety/mod.rs:21-86`)

- `C:\Windows` and subdirectories: `System32`, `SysWOW64`, `WinSxS`, `Installer`, `config`, `drivers`, `wbem`, `spool`, `ServiceProfiles`, `Microsoft.NET`, `Assembly`, `AppReadiness`, `diagnostics`, `Logs`, `Temp`, `SoftwareDistribution`, `boot`
- `C:\Program Files`, `C:\Program Files (x86)`
- `C:\ProgramData`

### Protected Files (exact filename match)

- `pagefile.sys`, `hiberfil.sys`, `swapfile.sys`
- `NTUSER.DAT`, `ntuser.dat`, `NTUSER.DAT.LOG1`, `NTUSER.DAT.LOG2`
- `UsrClass.dat`, `UsrClass.dat.LOG1`, `UsrClass.dat.LOG2`

### User-Profile Critical Files (full paths)

- `%USERPROFILE%\NTUSER.DAT*`
- `%USERPROFILE%\AppData\Local\Microsoft\Windows\UsrClass.dat*`

### NOT Protected (intentionally)

- `%USERPROFILE%\AppData\Local\Temp` — cleanable
- `%USERPROFILE%\Downloads` — cleanable
- Browser cache directories — cleanable

### Status: ✅ VERIFIED IN SOURCE

The previous over-blocking of entire `USERPROFILE` and `APPDATA` has been removed (Commit `8733712`). Only specific critical files are now protected.

---

## 3. Reparse Point Detection

### Implementation

- `safety/mod.rs`: `is_reparse_point()` checks `metadata.file_attributes() & 0x400 != 0`
- `scanner/mod.rs`: `is_reparse_point()` same check; used in `should_skip_entry()` via `WalkDir::filter_entry`
- WalkDir configured with `follow_links(false)` and `same_file_system(true)`

### Status: ✅ VERIFIED IN SOURCE

Reparse points (symlinks, junctions, mount points) are detected and skipped before directory descent. `validate_cleanup_path()` also rejects reparse points.

---

## 4. TOCTOU Protection (File Replacement Detection)

### Implementation (`src-tauri/src/cleanup.rs` + `recommendations.rs`)

1. **Scan time**: Each recommendation computes and stores a BLAKE3 content hash in `metadata.content_hash`
2. **Database**: `fetch_expected_hashes()` retrieves stored hashes at cleanup time
3. **Cleanup time**: `verify_file_identity()` checks:
   - File index (inode) match
   - Modified time match
   - Content hash match (if expected hash provided)

If any check fails, cleanup is aborted with "File identity verification failed - file may have been replaced".

### Status: ✅ VERIFIED IN SOURCE

All 11 recommendation types store `content_hash` in metadata. `CleanupEngine.verify_file_identity()` verifies content hash when provided. `fetch_expected_hashes()` queries the database.

---

## 5. File-in-Use Detection

### Implementation (`safety/mod.rs:162-170`)

`is_in_use()` attempts to open the file with write access (`OpenOptions::new().write(true).open(path)`). If the open succeeds, the file is NOT in use (returns false). If it fails, the file is considered in use (returns true).

### Status: ✅ VERIFIED IN SOURCE

Called in `is_cleanup_allowed()` and implicitly via `validate_cleanup_path()` flow.

---

## 6. Cleanup Methods (Safety Priority)

| Method | Implementation | Default | Safety |
|--------|---------------|---------|--------|
| Recycle Bin | `SHFileOperationW` with `FOF_ALLOWUNDO | FOF_NOCONFIRMATION | FOF_NOERRORUI | FOF_SILENT` | ✅ Yes | Reversible via Recycle Bin |
| Quarantine | Move to app-managed folder with manifest + DB record | Optional | Restorable via app |
| Permanent | `fs::remove_file` / `remove_dir_all` | No | Irreversible, explicit only |

### Status: ✅ VERIFIED IN SOURCE

Recycle Bin is the default method. Permanent deletion requires explicit selection.

---

## 7. Database Security

### Implementation (`src-tauri/src/storage/mod.rs`)

- SQLite via SQLx with `journal_mode=WAL` (crash consistency)
- Connection string: `sqlite://path?mode=rwc&journal_mode=WAL`
- Versioned migrations via `sqlx::migrate!("./migrations")`
- Foreign keys with CASCADE deletes
- Prepared (parameterized) queries — no SQL injection
- Local-only database at `%APPDATA%\SpacePilot\spacepilot.db`

### Status: ✅ VERIFIED IN SOURCE

WAL mode confirmed in connection string (line 17 of storage/mod.rs).

---

## 8. Privacy Guarantees

| Guarantee | Implementation | Status |
|-----------|---------------|--------|
| Zero network communication | No HTTP client in backend; no `reqwest`, `ureq`, etc. | ✅ Verified (Cargo.toml has no network crates) |
| No telemetry | No analytics, crash reporting, usage tracking | ✅ Verified |
| No accounts / cloud sync | Local-first, no authentication | ✅ Verified |
| Local database | SQLite on device only | ✅ Verified |
| No auto-update | Manual updates only | ✅ Verified |

---

## 9. Capability Permissions (Tauri)

`tauri.conf.json` grants least-privilege permissions:

- `core:default`
- `dialog:allow-open`, `dialog:allow-save`
- `fs:allow-read-file`, `fs:allow-read-dir`, `fs:allow-exists`, `fs:allow-metadata`
- `opener:default`
- `shell:allow-open`

No `fs:allow-write`, `fs:allow-remove`, `shell:allow-execute`, or `plugin:process` permissions. Filesystem write/remove is performed via native Rust code (not Tauri FS plugin), gated by the SafetyEngine.

---

## 10. Findings & Recommendations

### ✅ Resolved

| ID | Finding | Fix |
|----|---------|-----|
| A-04 | Over-blocking: entire `USERPROFILE` + `APPDATA` protected | Restricted to specific critical files (NTUSER.DAT*, UsrClass.dat*) |
| A-05 | No file replacement detection (TOCTOU) | BLAKE3 content hash at scan + cleanup time |
| A-06 | Weak file identity (inode + mtime only) | Content hash added to identity verification |
| A-08 | No hard-link awareness in duplicates | `file_index` uniqueness counted in reclaimable space |
| A-10 | API callback bug (`onScanCancelled`) | Fixed signature mismatch |
| A-11 | No WAL mode | `journal_mode=WAL` in connection string |
| A-12 | CSS syntax errors | Fixed missing closing parens |
| S-03 | Protected file bare filename mismatch | Case-insensitive filename match + full system-drive paths |
| A-07 | No incremental scanning | Implemented ScanType enum (Full/Quick/Incremental) |
| A-09 | No frontend list virtualization | VirtualList component implemented |
| A-14 | Quarantine size not refreshed | Auto-refresh on load, after clear quarantine |

### ⚠️ Open (Cannot verify runtime due to AppLocker)

| ID | Finding | Risk | Required |
|----|---------|------|----------|
| S-01 | Build blocked by Windows Code Integrity policy | Cannot produce verifiable binary | Build on clean machine / administrator exception for Policy ID {0283ac0f-fff1-49ae-ada1-8a933130cad6} |
| S-02 | No runtime security tests | Path traversal, reparse bypass, protected path bypass untested at runtime | Run `safety_tests.rs`, `scanner_tests.rs` on unblocked machine |
| S-04 | No database encryption | SQLite DB at `%APPDATA%` not encrypted | Consider SQLCipher for sensitive environments |
| S-05 | `is_in_use` has TOCTOU window | File could be opened between check and delete | Content hash verification mitigates (hash checked at delete time) |

---

## 11. Security Test Coverage (Planned, Blocked)

The following security tests are written in `src-tauri/tests/safety_tests.rs` but cannot execute due to AppLocker:

| Test | Purpose |
|------|---------|
| `test_is_protected_windows_system_paths` | Windows system paths blocked |
| `test_is_protected_program_files` | Program Files / ProgramData blocked |
| `test_is_protected_user_profile_critical_files` | NTUSER.DAT*, UsrClass.dat* blocked |
| `test_user_temp_directory_is_cleanable` | Temp directory NOT blocked |
| `test_user_downloads_directory_is_cleanable` | Downloads NOT blocked |
| `test_browser_caches_are_cleanable` | Browser caches NOT blocked |
| `test_validate_cleanup_path_protected` | Protected path validation rejects |
| `test_validate_cleanup_path_reparse_point` | Reparse point validation rejects |
| `test_is_reparse_point` | Symlink/junction detection |
| `test_is_in_use` | File-in-use detection |
| `test_is_system_directory` | System directory classification |

---

## 12. Conclusion

SpacePilot's security architecture is sound with defense-in-depth: path canonicalization, protected-prefix allowlist, reparse-point detection, file-in-use checks, BLAKE3 content-hash TOCTOU protection, Recycle-Bin-default cleanup, WAL-mode SQLite, and zero network communication. All controls are implemented in source code and verified via static review.

### Security Controls Verified via Source Code Review

| Control | Implementation | Status |
|---------|---------------|--------|
| Path canonicalization | `Path::canonicalize()` before all operations | ✅ Source verified |
| Protected prefix allowlist | `C:\Windows`, `C:\Program Files`, `C:\Program Files (x86)`, `C:\ProgramData` + subdirs | ✅ Source verified |
| Protected filename match | Case-insensitive match for pagefile.sys/hiberfil.sys/swapfile.sys | ✅ Source verified |
| Full-path protected files | NTUSER.DAT*, UsrClass.dat* at user profile | ✅ Source verified |
| Reparse point detection | `FILE_ATTRIBUTE_REPARSE_POINT` (0x400) check | ✅ Source verified |
| File-in-use detection | Write access test via `OpenOptions` | ✅ Source verified |
| TOCTOU protection | BLAKE3 content hash at scan + cleanup | ✅ Source verified |
| Recycle Bin default | `SHFileOperationW` with `FOF_ALLOWUNDO` | ✅ Source verified |
| Quarantine + restore | App-managed folder with manifest + DB record | ✅ Source verified |
| WAL mode SQLite | `journal_mode=WAL` in connection string | ✅ Source verified |
| Zero network communication | No network crates in Cargo.toml | ✅ Source verified |

**Runtime verification is blocked** by Windows Code Integrity policy preventing Rust compilation (confirmed on 3 machines). To complete the security audit at runtime, the build must run on a machine without Code Integrity restrictions (or with an administrator exception for Policy ID `{0283ac0f-fff1-49ae-ada1-8a933130cad6}`), after which `safety_tests.rs`, `scanner_tests.rs`, `cleanup_tests.rs`, `analyzer_tests.rs`, and `database_tests.rs` should be executed.

---

**Audit Completed**: 2026-12-16  
**Next Review**: After successful build on unblocked machine
