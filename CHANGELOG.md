# Changelog

All notable changes to SpacePilot are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Fixed
- Tauri managed database state: `src-tauri/src/lib.rs` now registers
  `Arc<Database>` (wrapping the SQLite pool) via `app.manage()` so every
  `State<'_, Arc<Database>>` command (`start_scan`, `get_scan_history`, and all
  database-backed commands) resolves state instead of failing with
  `"state not managed for field 'db'"`.
- UI layout: `Card`, `CardHeader`, `CardContent`, and `CardFooter` rendered
  children inside an inline `<span>`, breaking block-level layout (e.g. `mb-6`
  on `CardHeader`). Changed to `<div>`; `Card.test.tsx` updated to assert
  against the correct root element.

### Added
- Regression tests for managed database state, scan-session persistence,
  scan history across database reopen, meaningful database errors, and
  concurrent database-operation safety (`src-tauri/tests/database_tests.rs`).
- `docs/DATABASE_STATE_ROOT_CAUSE.md` documenting the bug, root cause, fix,
  architecture, and regression tests.
- Genuine screenshots captured from the running Windows desktop application:
  `docs/screenshots/{dashboard,drive-analysis,smart-cleanup,duplicate-finder,
  large-files,scan-history,settings}.png` (consistent 1618 × 1047).
- `docs/WINDOWS_ACCEPTANCE_TEST_REPORT.md` — full Windows acceptance test
  results (runtime launch, database, seven-page matrix, security, screenshots,
  installer status, release decision).
- `docs/FINAL_ACCEPTANCE_BASELINE.md` — Phase 0 baseline of completed work,
  test status, environment capabilities, and release blockers.
- `docs/SCREENSHOT_INDEX.md` updated to reflect captured screenshots.
- Shared `sp-*` design-system components (Button, Badge, Card, Input,
  Progress, Select, Toaster) with dark/light theme CSS variables.
- Component API fixes: Badge and Progress now honor the `size` prop; Progress
  renders size/transition classes; removed unused imports.

## [1.0.1] - 2026-12-17

### Added
- Multi-resolution application icon (`icon.ico`, `icon.png`, `32x32.png`,
  `128x128.png`, `128x128@2x.png`) replacing 70-byte placeholder icons.
- `tauri-build` build dependency and `build.rs` invocation for Windows
  resource/manifest embedding.
- Least-privilege Tauri capabilities (`capabilities/default.json`): removed
  broad `fs:allow-write-file`, `fs:allow-remove-*`, and `shell:allow-execute`;
  retains `core:default`, `dialog:default`, `opener:default`, `shell:default`,
  `shell:allow-open`.
- Content Security Policy in `tauri.conf.json` replacing the previously null CSP.
- Genuine screenshot: `docs/screenshots/dashboard.png`.
- `CHANGELOG.md` and `LICENSE`.
- GitHub Actions CI workflow (`.github/workflows/ci.yml`).

### Changed
- Bumped version from `1.0.0` to `1.0.1` in `package.json`,
  `src-tauri/Cargo.toml`, and `src-tauri/tauri.conf.json`.
- Rewrote protected-path handling in `safety/mod.rs`:
  - Strip the Windows `\\?\` extended-length prefix before prefix matching
    (`normalize_path_for_match`).
  - Case-insensitive comparison.
  - Protected filenames (`NTUSER.DAT`, `UsrClass.dat`, `pagefile.sys`,
    `hiberfil.sys`, `swapfile.sys`, etc.).
  - Check all ancestors for reparse points in `is_reparse_point`.
  - `validate_cleanup_path` rejects reparse points on the original path before
    `canonicalize()`.
- Replaced unstable `MetadataExt::file_index()` with stable
  `GetFileInformationByHandle`-based `get_file_index()`.
- `cleanup.rs`:
  - `move_to_quarantine` builds strictly relative quarantine paths
    (`build_quarantine_relative_path`).
  - Added `move_with_cross_drive_fallback` for cross-volume moves.
  - `restore_from_quarantine` validates against `SafetyEngine` and deletes the
    `quarantine_records` row.
  - `clear_quarantine` deletes DB rows.
  - `move_to_recycle_bin` strips `\\?\` before `SHFileOperationW`.
  - TOCTOU file-identity verification (file index + mtime + BLAKE3 hash).
- Updated 5 Windows-gated integration test files plus `linux_tests.rs` to match
  current code.

### Fixed
- 16 Windows compilation errors in `cleanup.rs`, `scanner/mod.rs`, and
  `scanner/drive.rs`; `cargo check --target x86_64-pc-windows-msvc` now passes
  with zero errors.
- CSS syntax errors (missing closing parentheses in `theme()` calls) across
  page styles.
- Protected path, WAL mode, and API callback issues from the critical safety
  fixes.

### Removed
- None.

### Security
- Capability scoping to least privilege.
- Path traversal protection: canonicalization + prefix checking against
  protected allowlist.
- Reparse point protection: `FILE_ATTRIBUTE_REPARSE_POINT` detection; never
  followed.
- TOCTOU protection: file identity verified (file index + mtime + BLAKE3
  content hash) immediately before deletion.
- All Windows security protections (Smart App Control, WDAC, AppLocker,
  Defender, execution policy) left intact; none were disabled.

## [1.0.0] - 2026-12-15

### Added
- Initial SpacePilot implementation: privacy-first, offline desktop storage
  analyzer and cleaner built with Tauri 2, React 18, TypeScript, and Rust.
- Seven application pages: Dashboard, Drive Analysis, Smart Cleanup, Duplicate
  Finder, Large Files, Scan History, Settings.
- Drive detection, filesystem scanning, storage analysis, large-file detection,
  3-stage BLAKE3 duplicate detection, smart recommendations.
- Safe cleanup via Windows Recycle Bin (default), Quarantine with restore, or
  permanent deletion with confirmations.
- SQLite persistence with WAL mode, versioned migrations, foreign-key
  constraints.
- Protected paths, reparse point handling, TOCTOU protection, no auto-elevation.
- Dark/light/system theme, responsive layout, real-time scan progress.
