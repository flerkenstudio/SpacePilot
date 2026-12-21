# Changelog

All notable changes to SpacePilot are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.1.2] - 2026-12-21

### Fixed
- **Responsive layout & horizontal overflow**: added `min-width: 0` across `.sp-page-content`, `.sp-card`, `.sp-card-header`, `.sp-card-content`, `.sp-metric-card`, and `PageHeader` action container; allowed `PageHeader` actions to wrap; adjusted `Dashboard` 3-column breakpoint from `lg:grid-cols-3` to `min-[1180px]:grid-cols-3` and `sp-grid-4` 2-column breakpoint to `1120px`; narrowed sidebar at `<=1280px`; added `min-w-0 overflow-x-auto` table wrappers so wide tables scroll internally instead of widening the page.
- **Progress bar accuracy & reduced-motion clarity**: shortened `.sp-indeterminate-bar` from `34%` to `24%` and replaced the solid `100%` reduced-motion bar with a diagonal striped pattern so an unknown-total active scan never resembles a nearly-complete determinate bar.
- **Overall vs. per-drive progress separation**: `ScanActivityPanel` now clearly distinguishes completed-drive overall progress (`0 / N drives done`) from the current drive's unknown-total indeterminate scan (`Total unknown`).
- **Rolling throughput visualization (fixed flat-line chart)**: added `computeThroughputSeries()` in `src/utils/scanEvents.ts` to compute true rolling 30-second interval rates instead of plotting cumulative average throughput, added auto-scaled Y-axis ticks (`max`/`0`), explicit time window label, `files/s` ↔ `MB/s` toggle, separate **Cur** vs **Avg** readouts, and an honest zero-interval/collecting-samples state.
- **Compact scanning status hierarchy**: reorganized `ScanActivityPanel` into 4 scannable bands (status/drive/cancel header, separated progress + phase stepper, 4-cell KPI row including dedicated Hashing card, and `splitPathParts` filename/parent activity + rolling chart).

### Added
- Regression tests in `src/test/scan-animation.test.tsx` for `splitPathParts`, `computeThroughputSeries` (rolling interval vs cumulative avg, zero throughput, insufficient samples), multi-drive progress separation, and `files/s` ↔ `MB/s` chart toggle.

### Changed
- Bumped authoritative version to `1.1.2` across `package.json`, `package-lock.json`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json`, `Layout.tsx`, and `Settings.tsx`.

## [1.1.1] - 2026-12-21

### Fixed
- **Installed app white screen / `localhost refused to connect` (`ERR_CONNECTION_REFUSED`)**: previous `v1.1.0` installers were built with `cargo build --release` without the Tauri `custom-protocol` feature, leaving `devUrl` (`http://localhost:1420`) active and omitting embedded `dist/` assets. Added explicit `custom-protocol = ["tauri/custom-protocol"]` feature declaration in `src-tauri/Cargo.toml`, updated CI release build to pass `--features custom-protocol`, and rebuilt both installers with `npx tauri build --bundles msi,nsis --features custom-protocol`.
- **Unwanted Windows console / terminal window on launch**: added `#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]` to `src-tauri/src/main.rs` so release builds compile as Windows GUI subsystem (`PE_SUBSYSTEM=2`) while preserving debug console output for `npm run tauri dev`.
- **Offline privacy hygiene**: removed external Google Fonts `<link>` tags from `index.html` (which violated offline-only expectations and were blocked by CSP); SpacePilot already uses native Windows system font fallbacks.
- **Version synchronization**: updated authoritative version to `1.1.1` across `package.json`, `package-lock.json`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json`, `Layout.tsx`, and `Settings.tsx`.

### Verified
- Installed `SpacePilot_1.1.1_x64-setup.exe` silently on Windows, launched the installed executable (`C:\Users\...\AppData\Local\SpacePilot\spacepilot.exe`) with zero dev server running, confirmed `PE_SUBSYSTEM=2`, zero child console processes (`msedgewebview2.exe` only), zero TCP port `1420` connections, captured a live screenshot showing the rendered Dashboard with real drive discovery and SQLite DB data, and cleanly uninstalled while preserving `%APPDATA%\spacepilot\SpacePilot\data\spacepilot.db`.
- Extracted `SpacePilot_1.1.1_x64_en-US.msi` via `msiexec /a` and confirmed the packaged `spacepilot.exe` has `PE_SUBSYSTEM=2` and embedded `dist/` JS/CSS assets (`index-_Jvo7WxL.js`, `index-BiC4_CFm.css`).

## [1.1.0] - 2026-12-21

### Added
- **Advanced Scanning & Analysis Animation Engine**: restrained Windows desktop motion design system in `src/design-system.css` (`transform`/`opacity` only, zero layout shifts) with global `prefers-reduced-motion` support and a persistent **Reduce non-essential animations** toggle in Settings (`data-reduced-motion="true"`).
- **Reusable Scan Activity & Completion UI**:
  - `ScanActivityPanel`: animated status dot, live counters (`tabular-nums`), honest indeterminate progress bar (no artificial percentages or fake `max = files + 500`), real phase stepper (`Initializing` → `Discovering` → `Scanning` → `Hashing` → `Analyzing` → `Saving` → `Completed`), middle-truncated active path with full tooltip, recent path trail, real throughput readout (`files/s`, `bytes/s`, hashed count), lightweight SVG activity sparkline from genuine samples, and `aria-live="polite"` summary announcements.
  - `ScanCompletionBanner`: honest completion, cancellation (with partial discovered counts), and failure states with Retry and direct navigation to Drive Analysis, Duplicate Finder, Large Files, and Smart Cleanup.
- **Extended Real Backend Scan Telemetry** (`src-tauri/src/models.rs`, `src-tauri/src/scanner/mod.rs`, `src-tauri/src/commands/scanner.rs`):
  - New `ScanStage` variants: `Discovering`, `Hashing`, `Saving` (all serde lowercase, backward-compatible).
  - Optional `ScanProgress` fields: `current_drive`, `current_is_directory`, `files_per_second`, `bytes_per_second`, `drives_completed`, `total_drives`, `files_hashed`, `timestamp_ms`.
- **Event Validation & Throttling** (`src/utils/scanEvents.ts`): strict runtime validation for `scan-progress` and `scan-completed` payloads, client-side progress throttler (120ms coalescing with immediate stage-transition flushes), middle-path truncation, and honest phase state computation.
- **Bounded Activity Store** (`src/store/index.ts`): caps live sparkline history at 60 samples and recent paths at 5 entries; persists `reduced_motion` cleanly without breaking the SQLite schema.
- **Focused Tests**: added `src/test/scan-animation.test.tsx` (13 tests) and `test_scan_emits_real_stage_sequence_and_telemetry` in `src-tauri/tests/scanner_tests.rs`.

### Changed
- Dashboard highlights actively scanned drives (`sp-drive-active`), replaces the artificial progress bar with `ScanActivityPanel`, and shows `ScanCompletionBanner` on completion, cancellation, or error.
- Drive Analysis adds smooth CSS tab transitions (`sp-tab-panel`), animated folder hierarchy expand/collapse (`sp-expand-panel`), restrained chart animation disabled under reduced motion or large datasets, and replaces the artificial progress bar with `ScanActivityPanel`.
- Duplicate Finder, Large Files, and Smart Cleanup add subtle reveal/expand transitions while keeping `VirtualList` instantaneous for large datasets.
- Layout header displays live scan stage, active drive, and file count, and unsubscribes scan listeners cleanly on unmount.
- Bumped authoritative version to `1.1.0` across `package.json`, `package-lock.json`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json`, `Layout.tsx`, and `Settings.tsx`.

### Fixed
- Fixed multi-drive progress counter reset in `src-tauri/src/scanner/mod.rs` by accumulating base file/directory/size/error/hash counts across drives.
- Replaced fixed 1,000-file-only progress emission with combined time-based (200ms) and count-based (250-entry) throttling so small scans and slow hashing update smoothly without flooding the UI.
- Removed fake `files_scanned + 500` progress bar calculation from Dashboard and Drive Analysis.

## [1.0.2] - 2026-12-21

### Added
- Shared `sp-*` design system (`src/design-system.css`, `src/components/ui/*`) with compact desktop layout, `ErrorBoundary`, `ConfirmationDialog`, `DataTable`, `EmptyState`, `ErrorState`, `LoadingState`, `MetricCard`, `PageHeader`, and `StatusBadge` components.
- Dark and light theme support refined across all seven pages (`Dashboard`, `Drive Analysis`, `Smart Cleanup`, `Duplicate Finder`, `Large Files`, `Scan History`, `Settings`).
- Regression tests for managed database state, scan-session persistence across reopen, concurrent DB safety (`src-tauri/tests/database_tests.rs`), dashboard null-response resilience (`src/test/dashboard-resilience.test.tsx`), and page workflows (`src/pages/pages.regression.test.tsx`).
- Genuine desktop application screenshots for all seven pages at consistent resolution under `docs/screenshots/`.
- GitHub issue and pull request templates (`.github/ISSUE_TEMPLATE/`, `.github/PULL_REQUEST_TEMPLATE.md`).

### Changed
- Bumped authoritative version to `1.0.2` across `package.json`, `package-lock.json`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json`, `Layout.tsx`, and `Settings.tsx`.
- Compact Windows desktop UI redesign across all seven pages with improved information density, formatting helpers (`src/utils/format.ts`), and responsive controls.
- Explicit user-confirmed cleanup support for `DuplicateFiles`, `InstallerFiles`, and `OldDownloads` via Recycle Bin or Quarantine while keeping `CleanupMethod::Permanent` strictly blocked for those types.
- CI workflow updated to run Rust validation and Windows compatibility checks natively on `windows-latest`.

### Fixed
- Vite dev-server watcher exclusion (`vite.config.ts`) ignoring `**/src-tauri/target/**` and `**/src-tauri/**` to prevent Windows `EBUSY: resource busy or locked` errors during Tauri development.
- Tauri managed database state: `src-tauri/src/lib.rs` registers `Arc<Database>` via `app.manage()` so database-backed commands resolve state cleanly.
- White-screen crash prevention for invalid/null backend responses and uncaught render errors.
- Folder hierarchy tree builder (`get_folder_tree`) now includes nested children sorted by size.
- UI layout: `Card`, `CardHeader`, `CardContent`, and `CardFooter` render as `<div>` instead of inline `<span>`.
- Backend analyzer, storage, scanner, and cleaner functional recovery.

### Security
- `SafetyEngine::is_path_excluded()` enforces user-excluded paths case-insensitively with canonicalization and `\\?\` prefix normalization.
- `SafetyEngine::is_explicit_user_cleanup_allowed()` strictly preserves protected-path, reparse-point, and in-use checks while continuing to disallow permanent deletion of duplicate/installer/old-download items.
- Content Security Policy, least-privilege Tauri capabilities, offline-only execution (no network crates), and TOCTOU identity checks preserved unchanged.
- Note: Installers remain **unsigned** (`certificateThumbprint: null`). Windows Smart App Control / Defender may display a warning on first run.

### Compatibility
- Windows 10 (1903+) / Windows 11 x64 with Microsoft Edge WebView2 Runtime.
- Backward-compatible SQLite schema and user settings with `v1.0.1`.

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
