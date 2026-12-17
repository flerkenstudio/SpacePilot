# SpacePilot — Release Readiness Audit (Phase 0 Baseline)

**Audit Date**: 2026-12-17  
**Repository**: `https://github.com/flerkenstudio/SpacePilot.git`  
**Branch / HEAD**: `master` @ `af04c2a` (synced with `origin/master`, working tree clean)  
**App Version**: `1.0.0` (`package.json`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json`)  
**Release Verdict**: **BLOCKED / NOT READY FOR RELEASE**

---

## 1. Executive Summary

SpacePilot is **not ready for a v1.0.0 Windows release**. While existing repository documentation (`MASTER_PROGRESS.md`, `WINDOWS_COMPATIBILITY_AUDIT.md`, `SECURITY_AUDIT.md`, `TEST_REPORT.md`) reports high readiness based on earlier WSL2/Linux checks, direct Phase 0 verification on Windows uncovered critical compilation, security, packaging, and functional blockers:

1. **Windows Rust backend does not compile**: `cargo check` and `cargo clippy` (with MSVC `vcvars64.bat`) fail with **16 errors and 16 warnings** across `src-tauri/src/cleanup.rs`, `src-tauri/src/scanner/mod.rs`, and `src-tauri/src/scanner/drive.rs`, including usage of unstable `#![feature(windows_by_handle)]` (`MetadataExt::file_index()`).
2. **Windows frontend build & test toolchain is broken**: `node_modules/` was installed on Linux/WSL2 and lacks Windows `.bin/*.cmd` shims and `@rollup/rollup-win32-x64-msvc`, causing `npm run lint`, `npm test`, and `npm run build` to fail.
3. **Critical Windows safety & cleanup bugs**:
   - `SafetyEngine::is_protected()` / `is_system_directory()` compare `\\?\C:\...` canonicalized paths against `C:\...` prefixes, risking a **protected-path bypass** on Windows.
   - `CleanupEngine::move_to_quarantine()` joins `quarantine_dir` with `C:\...` (after stripping `\\?\`), which overwrites `quarantine_dir` and renames files in place instead of moving them to quarantine.
4. **Missing release assets & build configuration**: `src-tauri/icons/icon.ico` is missing (referenced by `tauri.conf.json`), PNG icons are 70-byte placeholders, `tauri-build` is missing from `Cargo.toml` `[build-dependencies]` and `build.rs`, `csp` is `null`, and `capabilities/default.json` grants broad unscoped `fs` and `shell:allow-execute` permissions.
5. **Broken/incomplete UI workflows**: Unrendered global error/toast state, unreachable cleanup confirmation modal (bypassing `settings.confirm_before_cleanup`), broken Select-All in Smart Cleanup, missing delete action in Duplicate Finder, dead folder/preview buttons, and unimplemented Clear All History.

---

## 2. Repository & Release State

| Item | Observed State | Notes / Discrepancies |
|---|---|---|
| **Branch** | `master` | Up to date with `origin/master` (`git fetch origin` succeeded). |
| **Working Tree** | Clean | No uncommitted or untracked changes. |
| **HEAD Commit** | `af04c2a` (`feat:`) | `28e5519` and `af04c2a` both have empty commit subjects (`feat:`). |
| **Git Tags** | `v1.0.0` → `b64287b` | **Stale tag**: `v1.0.0` points to the initial commit (`b64287b`), *before* all critical safety fixes (`6d3eb44`, `288d50d`, `8392641`, `28e5519`, `af04c2a`). |
| **GitHub Releases** | None (0) | `gh release list` returned empty output. |
| **Version Strings** | `1.0.0` | `package.json`, `Cargo.toml`, and `tauri.conf.json` specify `1.0.0`; several docs reference `1.0.0 (pre-release) → 2.0.0-dev`. |
| **CI/CD Workflows** | Missing | `.github/workflows/` does not exist; no automated lint, test, build, or release workflows. |
| **LICENSE** | Missing | No `LICENSE` file in repo root (`README.md` and `RELEASE_NOTES.md` state `Proprietary — SpacePilot Team`). |
| **CHANGELOG.md** | Missing | No `CHANGELOG.md` (`RELEASE_NOTES.md` covers v1.0.0 only). |

---

## 3. Implemented Features

### 3.1 Frontend (7 Application Areas — `src/`)
- **Routing (`src/App.tsx`)**: 7 routes under `Layout` (`/`, `/drives`, `/cleanup`, `/duplicates`, `/large-files`, `/history`, `/settings`). Missing `*` fallback/404 route.
- **Dashboard (`src/pages/Dashboard.tsx`)**: Displays drives and quick scan actions, but `loadLastScan()` is a no-op stub, `startScan()` navigates to `/drives` immediately (unmounting its own scan event listeners), and there is no empty state when `drives.length === 0`.
- **Drive Analysis (`src/pages/DriveAnalysis.tsx`)**: Category breakdown, folder tree, and extension stats exist, but `drive` state is typed as `any`, error states only `console.error`, empty states are missing for breakdown views, and leaf folder selection has no action buttons.
- **Smart Cleanup (`src/pages/SmartCleanup.tsx`)**: Risk-filtered recommendations exist, but the **Select-All checkbox mutates a `Set` in place** (broken reactivity), and the **`showConfirm` confirmation modal is dead/unreachable code**—floating action buttons invoke `confirmCleanup()` directly and ignore `settings.confirm_before_cleanup`.
- **Duplicate Finder (`src/pages/DuplicateFinder.tsx`)**: Displays duplicate groups with `VirtualList`, but **there is no delete/cleanup action** for selected files, per-file `Preview` (`Eye`) and `Open folder` (`FolderOpen`) buttons have no `onClick` handlers, and `minSize` `<select>` triggers reload `onBlur` instead of `onChange`.
- **Large Files (`src/pages/LargeFiles.tsx`)**: Sortable/filterable virtualized list exists, but `Open containing folder` (`FolderOpen`) has no `onClick` handler, `threshold` `<select>` only triggers `onBlur`, and there is no error UI.
- **Scan History (`src/pages/ScanHistory.tsx`)**: Lists scans, cleanup operations, and quarantine records with a working restore flow (`cleanerApi.restoreFromQuarantine`), though the card `<button>` wraps `<Button>View</Button>` (nested interactive elements without `stopPropagation()`) and `loadHistory()` lacks error UI.
- **Settings (`src/pages/Settings.tsx`)**: Theme, scan behavior, excluded path validation (`pathValidation.ts`), and cleanup options exist, but Language `<Select>` is a hardcoded no-op placeholder, Default Cleanup Method writes `'recycle_bin' | 'quarantine'` into `settings.quarantine_location`, `Clear All History` is unimplemented, `excludedPathErrors[index]` can misalign when empty lines exist, `handleSave` fails silently, and the Storage tab falsely claims `"Encrypted At Rest"`.
- **Global State & Notifications**: `useStore().last_error` is never rendered in `App.tsx` or `Layout.tsx`. `Toaster` (`src/components/ui/Toaster.tsx`) renders `<ToastProvider>{null}</ToastProvider>` and `useToast()` is unused. `settingsApi.getSettings()` is never called on startup to sync SQLite settings with `localStorage`.

### 3.2 Backend (`src-tauri/src/`)
- **Tauri Commands (`src/lib.rs`, `src/commands/`)**: 24 commands registered. `get_scan_progress` (`commands/scanner.rs`) is a stub returning `Ok(None)`, and `ProgressTracker` is never updated by `Scanner::scan_drives`.
- **Drive Detection (`src/scanner/drive.rs`)**: Uses Win32 `GetLogicalDriveStringsW`, `GetDiskFreeSpaceExW`, `GetDriveTypeW`, `GetVolumeInformationW` (currently fails to compile on Windows).
- **Filesystem Scanning (`src/scanner/mod.rs`)**: Uses `WalkDir` (`follow_links(false)`, `same_file_system(true)`) + Rayon. `ScanType::Full` hashes every file synchronously during walk; `UserSettings` (`excluded_paths`, `scan_hidden_files`, `scan_system_files`) are never enforced.
- **Duplicate Detection & Recommendations (`src/analyzer/`)**: 3-stage BLAKE3 pipeline in `duplicates.rs` (hard-link aware) and 11 rule-based detectors in `recommendations.rs` (which duplicates duplicate detection without hard-link awareness, and `find_recycle_bin` is dead code because `$RECYCLE.BIN` is skipped).
- **Safety & Cleanup (`src/safety/mod.rs`, `src/cleanup.rs`)**: Implements path canonicalization, protected prefixes/filenames, reparse point checks, file-in-use checks, BLAKE3 identity verification, Recycle Bin (`SHFileOperationW`), Quarantine, and Permanent delete—with critical Windows bugs detailed below.
- **Persistence (`src/storage/mod.rs`, `src-tauri/migrations/`)**: SQLite via SQLx with 3 migrations and WAL mode (unencrypted).

---

## 4. Build Status

### 4.1 Frontend Checks (Windows Host)
| Command | Exit Code | Result |
|---|---|---|
| `npm run lint` | **1** | `'eslint' is not recognized` (`node_modules/.bin/` has only Unix shims). |
| `npm test` | **1** | `'vitest' is not recognized` (`node_modules/.bin/` has only Unix shims). |
| `npm run build` | **1** | `'tsc' is not recognized` (`node_modules/.bin/` has only Unix shims). |
| `node .\node_modules\typescript\bin\tsc --noEmit` | **0** | TypeScript strict check passes (0 errors). |
| `node .\node_modules\eslint\bin\eslint.js . --ext ts,tsx --report-unused-disable-directives --max-warnings 0` | **0** | 0 errors/warnings (note: `.eslintrc.json` disables `react-hooks/exhaustive-deps`, `react-hooks/refs`, `react-hooks/set-state-in-effect`, `react-hooks/immutability`, `@typescript-eslint/no-unused-vars`, `@typescript-eslint/no-explicit-any`). |
| `node .\node_modules\vitest\vitest.mjs run` | **1** | Fails: `Error: Cannot find module @rollup/rollup-win32-x64-msvc`. |
| `node .\node_modules\vite\bin\vite.js build` | **1** | Fails: `Error: Cannot find module @rollup/rollup-win32-x64-msvc`. |

### 4.2 Backend Checks (Windows Host, in `src-tauri/`)
| Command | Exit Code | Result |
|---|---|---|
| `cargo fmt --check` | **0** | Formatting clean. |
| `cargo check` (default shell, no MSVC env) | **101** | `error: linker 'link.exe' not found` on `serde_core` build script. |
| `cargo clippy` (default shell, no MSVC env) | **101** | `error: linker 'link.exe' not found`. |
| `cargo test` (default shell, sandboxed) | **101** | Failed to download dev-dependency `tempfile v3.27.0` from `static.crates.io`. |
| `cargo check` (with VS 2026 BuildTools `vcvars64.bat`) | **101** | **Fails with 16 errors and 16 warnings** (`cleanup.rs`, `scanner/mod.rs`, `scanner/drive.rs`). |
| `cargo clippy` (with VS 2026 BuildTools `vcvars64.bat`) | **101** | **Fails with 16 errors and 16 warnings** (same compilation failures). |

---

## 5. Test Coverage

- **Frontend (`src/*.test.*`)**: 8 Vitest test files exist (`store.test.ts`, `pathValidation.test.ts`, 6 UI component tests — previously reported as 122 tests in WSL2), **currently unrunnable on Windows** until `node_modules` is reinstalled. Page components (`src/pages/*`) and `src/services/api.ts` have **0 unit/integration tests**. E2E tests: **0**.
- **Backend (`src-tauri/tests/`)**:
  - 5 Windows-gated integration test files (`safety_tests.rs`, `scanner_tests.rs`, `cleanup_tests.rs`, `analyzer_tests.rs`, `database_tests.rs`) are **stale** and fail to match current code (e.g., `ScanSession` missing `scan_type`, `CleanupEngine::new` taking `Arc<Database>` instead of `Database`, calling private `move_to_recycle_bin` with 3 args instead of 4).
  - Previously, only 3 lib unit tests and 7 Linux integration tests (`linux_tests.rs`) ran in WSL2; **0 Windows runtime tests have ever executed**.

---

## 6. Known Bugs

### Backend Bugs
1. **16 Windows Rust compilation errors**:
   - `cleanup.rs:162`: `Cow<'_, str>` does not implement `AsRef<OsStr>`.
   - `cleanup.rs:169`: `HWND(0)` expects `*mut c_void`, not `usize`.
   - `cleanup.rs:171,172,176` & `scanner/drive.rs:66,74,92`: `PCWSTR` not in scope (`windows::core::PCWSTR`).
   - `cleanup.rs:173`: `fFlags` expects `u16`, got `FILEOPERATION_FLAGS` in `windows` 0.58.
   - `cleanup.rs:174`: `fAnyOperationsAborted: false` expects `BOOL`, not `bool`.
   - `cleanup.rs:381` & `scanner/mod.rs:37`: `MetadataExt::file_index()` requires nightly `#![feature(windows_by_handle)]` and returns `Option<u64>`, not `u64`.
   - `scanner/drive.rs:129`: `Drive::letter` expects `String`, got `&str`.
2. **Quarantine path join bug (`cleanup.rs:228-233`)**: `validated_path.strip_prefix("\\\\?\\")` leaves `C:\...`; `self.quarantine_dir.join("C:\\...")` replaces `quarantine_dir` with `C:\...`, renaming the file in place instead of moving it to quarantine. Also, `fs::rename` fails across different drive letters (`D:` → `C:`).
3. **Quarantine DB desync**: Neither `restore_from_quarantine` nor `clear_quarantine` deletes rows from `quarantine_records` in SQLite.
4. **Performance & scaling bugs**: `scan_drives` (`scanner/mod.rs:163-164`) accumulates `all_files.len()` per drive (quadratic overcount); `calculate_folder_sizes` (`scanner/mod.rs:503-511`) is $O(N^2)$; `delete_stale_file_records` and `fetch_expected_hashes` (`storage/mod.rs`) build unchunked `IN (?, ...)` clauses risking `SQLITE_MAX_VARIABLE_NUMBER` limits.
5. **Dead/unwired features**: `get_scan_progress` returns `Ok(None)`, `ProgressTracker` is never updated, `UserSettings` (`excluded_paths`, `scan_hidden_files`, `scan_system_files`) are ignored by `Scanner`/`SafetyEngine`, `recommendations::find_recycle_bin` is dead code, and `"ts"` in `scanner/mod.rs:572` is shadowed by `"ts"` at L561.

### Frontend Bugs
1. **Unrendered errors & toasts**: `last_error` is never displayed; `Toaster` renders `{null}` and `useToast()` is unused.
2. **Smart Cleanup**: Select-All mutates `Set` in place; `showConfirm` modal is unreachable and `settings.confirm_before_cleanup` is bypassed.
3. **Duplicate Finder & Large Files**: `Preview` and `Open folder` buttons have no `onClick` handlers; Duplicate Finder has no delete/cleanup action; `<select>` filters use `onBlur` instead of `onChange`.
4. **Dashboard**: `loadLastScan()` is a stub; `startScan()` navigates away immediately, tearing down scan event listeners.
5. **Settings & History**: Language `<Select>` is a no-op; Default Cleanup Method corrupts `quarantine_location`; `Clear All History` is unimplemented; `excludedPathErrors` index mismatches when empty lines exist; `ScanHistory` has nested interactive `<button>` elements; `settingsApi.getSettings()` is never synced on startup.

---

## 7. Security Concerns

| Severity | Area | Finding |
|---|---|---|
| **Critical** | Protected-Path Bypass (`safety/mod.rs`) | `is_protected()` (L134) and `is_system_directory()` (L255) call `path.canonicalize()`, which returns `\\?\C:\...` on Windows, whereas `protected_prefixes` / `protected_paths` store `C:\...` without `\\?\`. `Path::starts_with` returns `false`, risking bypass of system path protection. |
| **Critical** | Protected Filenames (`safety/mod.rs`) | `NTUSER.DAT` / `UsrClass.dat` bare names (L94-106) never match canonicalized full paths; only `%USERPROFILE%` is covered. |
| **Critical** | Quarantine Restore (`cleanup.rs`) | `restore_from_quarantine` does not validate `original_path` through `SafetyEngine`. |
| **High** | Tauri Capabilities & CSP | `tauri.conf.json` sets `csp: null`. `capabilities/default.json` grants unscoped `fs:default`, `fs:allow-write-file`, `fs:allow-remove-file`, `fs:allow-remove-dir`, `fs:allow-rename-file`, `shell:default`, `shell:allow-open`, and `shell:allow-execute` to `main`. |
| **High** | Reparse Points & TOCTOU | `validate_cleanup_path` checks `FILE_ATTRIBUTE_REPARSE_POINT` only on the leaf path before `canonicalize()`, not ancestor directories. `expected_hash` is `None` for non-recommendation cleanups, and path-based TOCTOU remains between closing the check handle and `SHFileOperationW` / `fs::rename` / `fs::remove_file`. |
| **Medium** | Plaintext Database | SQLite DB is unencrypted, contradicting the Settings UI `"Encrypted At Rest"` claim. |
| **Medium** | `is_in_use` on Directories | `OpenOptions::write(true)` fails on directories, blocking `EmptyFolders` cleanup. |

---

## 8. Windows Compatibility

- **Toolchain**: Native Windows compilation requires MSVC `vcvars64.bat` (`link.exe`) and currently fails with 16 Rust errors (Win32 API signatures in `windows` 0.58 + unstable `file_index()`).
- **Node Dependencies**: `node_modules` must be reinstalled on Windows (`npm ci`) to generate `.bin/*.cmd` shims and install `@rollup/rollup-win32-x64-msvc`.
- **Tauri Build Hook**: `Cargo.toml` lacks `tauri-build` in `[build-dependencies]` and `build.rs` does not call `tauri_build::build()`, which is required for Windows resource/manifest embedding.
- **Extended-Length Paths**: `SHFileOperationW` does not support `\\?\` paths returned by `canonicalize()` on Windows; paths must be normalized after safety validation.
- **Code Signing**: `certificateThumbprint` is `null` in `tauri.conf.json` (unsigned installers risk Smart App Control blocks).

---

## 9. Documentation Gaps & Contradictions

1. **Overstated Readiness**: `MASTER_PROGRESS.md`, `WINDOWS_COMPATIBILITY_AUDIT.md`, `TEST_REPORT.md`, and `FINAL_COMPLETION_REPORT.md` claim Windows source compatibility and complete frontend/backend features based on WSL2 Linux builds, whereas Windows compilation fails and core UI controls are broken.
2. **Security Doc Drift**:
   - `SECURITY_AUDIT.md` (Section 9) and `SECURITY.md` claim `capabilities` do not grant `fs:allow-write`, `fs:allow-remove`, or `shell:allow-execute`, directly contradicting `capabilities/default.json`.
   - `SECURITY.md` claims `#[forbid(unsafe_code)]` (incompatible with Win32 FFI in `cleanup.rs`/`drive.rs`) and still lists `AppData` as protected.
   - Settings UI claims `"Encrypted At Rest"` for an unencrypted SQLite database.
3. **Duplicate / Divergent Docs**: Root `ARCHITECTURE.md` (304 lines) vs `docs/ARCHITECTURE.md` (184 lines); `COMPLETION_REPORT.md` vs `FINAL_COMPLETION_REPORT.md`.
4. **Stale Metadata**: `MASTER_PROGRESS.md` cites `28e5519` instead of `af04c2a`; `TEST_REPORT.md` claims test files are untracked and `npm audit` has 0 vulns (vs 5 moderate in `MASTER_PROGRESS.md`); `RELEASE_NOTES.md` cites React Router 6 (vs v7 in `package.json`); docs mix `1.0.0` and `2.0.0-dev`.
5. **Missing Standard Files**: No `LICENSE`, no `CHANGELOG.md`, and no `.github/workflows/*` CI configuration.

---

## 10. Missing Screenshots & Assets

- **Icons (`src-tauri/icons/`)**: `icon.ico` is **missing** (referenced by `tauri.conf.json:41-42` for NSIS `installerIcon`/`uninstallerIcon`). Existing PNGs (`32x32.png`, `128x128.png`, `128x128@2x.png`, `icon.png`) are 70-byte placeholders.
- **Screenshots (`docs/screenshots/`)**: Directory does not exist. All **12 screenshots** required by `docs/SCREENSHOT_INDEX.md` (`dashboard.png`, `drive-analysis.png`, `smart-cleanup.png`, `duplicate-finder.png`, `large-files.png`, `scan-history.png`, `settings.png`, `scan-progress.png`, `scan-results.png`, `cleanup-confirmation.png`, `cleanup-completion.png`, `empty-state.png`) are missing.

---

## 11. Release Blockers

### P0 — Must Fix Before Any Release
1. **Fix 16 Windows Rust compilation errors** in `cleanup.rs`, `scanner/mod.rs`, `scanner/drive.rs` (remove unstable `file_index()`, fix `windows` 0.58 types/imports and `Cow`/`String` mismatches).
2. **Fix `SafetyEngine` `\\?\` prefix mismatch** so `is_protected()` / `is_system_directory()` normalize Windows extended-length prefixes before prefix matching, and validate ancestor directories for reparse points.
3. **Fix `CleanupEngine::move_to_quarantine()`** path join bug (never join `C:\...` onto `quarantine_dir`), handle cross-volume moves, validate `restore_from_quarantine` with `SafetyEngine`, and sync `quarantine_records` on restore/clear.
4. **Reinstall `node_modules` on Windows** (`npm ci`) so `tsc`, `eslint`, `vitest`, and `vite build` run natively.
5. **Fix `Cargo.toml` / `build.rs` and `src-tauri/icons/`**: Add `tauri-build` to `[build-dependencies]`, call `tauri_build::build()`, and provide valid `icon.ico` and PNG icons.
6. **Fix Smart Cleanup confirmation bypass & Select-All** and **add Duplicate Finder delete/cleanup workflow** (or remove non-functional selection controls).

### P1 — High Priority Before v1.0.0 Tag/Distribution
7. **Lock down Tauri security**: Set a strict CSP in `tauri.conf.json` and scope `capabilities/default.json` to least privilege (remove unused `fs:allow-write-file`, `fs:allow-remove-*`, `shell:allow-execute`).
8. **Update & run Windows integration tests** (`safety_tests.rs`, `scanner_tests.rs`, `cleanup_tests.rs`, `analyzer_tests.rs`, `database_tests.rs`) on Windows.
9. **Wire broken frontend controls & error handling**: Render `last_error` / `Toaster`, fix `Dashboard` scan listener lifecycle, fix `Open folder` / `onChange` handlers, sync SQLite settings on startup, and remove/fix Settings UI `"Encrypted At Rest"` claim and `quarantine_location` overload.
10. **Enforce `UserSettings`** (`excluded_paths`, `scan_hidden_files`, `scan_system_files`) in `Scanner` / `SafetyEngine` and chunk SQLite `IN (...)` queries.

### P2 — Release Hygiene & Packaging
11. **Re-tag `v1.0.0`** (after fixes) and publish GitHub Release with signed Windows MSI/NSIS installers (`certificateThumbprint`).
12. **Add CI/CD** (`.github/workflows/`), `LICENSE`, `CHANGELOG.md`, capture the 12 screenshots in `docs/screenshots/`, and consolidate/update documentation.

---

## 12. Recommended Fixes (Phased)

1. **Phase 1 — Windows Build & Toolchain Unblock**: Run `npm ci` on Windows; add `tauri-build` to `src-tauri/Cargo.toml` and `build.rs`; fix the 16 Rust compile errors (replace unstable `file_index()` with stable Windows file ID or `0` fallback); verify `cargo check`, `cargo clippy`, `npm test`, and `npm run build` exit 0 on Windows.
2. **Phase 2 — Critical Safety & Quarantine Fixes**: Normalize `\\?\` prefixes in `SafetyEngine` and `SHFileOperationW`; check ancestor reparse points; fix `move_to_quarantine` destination path construction and cross-drive fallback; clean up `quarantine_records` in SQLite; enforce `UserSettings` in `Scanner`; tighten `capabilities/default.json` and `tauri.conf.json` CSP.
3. **Phase 3 — Frontend & Integration Fixes**: Fix `SmartCleanup` Select-All and confirmation modal; implement Duplicate Finder cleanup action and `Open folder` handlers; wire `Toaster` / `last_error` and startup settings sync; fix `Settings` field overloading and false `"Encrypted At Rest"` label.
4. **Phase 4 — Test, Assets & Release**: Update the 5 Windows test suites and run full `cargo test` + `vitest` on Windows; add real `icon.ico`/PNGs; capture GUI screenshots on Windows; add `.github/workflows/`, `LICENSE`, `CHANGELOG.md`; reconcile docs; build & sign MSI/NSIS installers and publish GitHub Release `v1.0.0`.
