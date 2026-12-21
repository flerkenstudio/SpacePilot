# SpacePilot v1.0.2 — Pre-Release

**Release date:** 2026-12-21  
**Tag:** `v1.0.2`  
**Status:** Public **pre-release**. All automated frontend and Rust test suites pass, both Windows x64 installers (MSI and NSIS) are freshly built and SHA-256 verified, and genuine desktop screenshots are included. Interactive install → launch → 7-page workflow → uninstall testing on both installers and code signing remain pending, so this release is published as a **pre-release** rather than promoted to stable.

---

## Overview

SpacePilot is a privacy-first, offline Windows desktop storage analyzer and safe cleaner built with Tauri 2, React 18, TypeScript, Rust, and SQLite (WAL mode). `v1.0.2` delivers the compact Windows desktop UI redesign across all seven pages, managed database state and backend functional recovery fixes, Vite Windows watcher fix, enhanced safety/cleanup protections, and refreshed Windows x64 installers.

---

## Highlights & Changes Since v1.0.1

### UI & Design System
- Compact Windows desktop UI redesign across all seven pages: **Dashboard**, **Drive Analysis**, **Smart Cleanup**, **Duplicate Finder**, **Large Files**, **Scan History**, and **Settings**.
- Shared `sp-*` design system (`src/design-system.css` and `src/components/ui/*`) with dark and light themes, `ErrorBoundary`, `ConfirmationDialog`, `DataTable`, `MetricCard`, `PageHeader`, `StatusBadge`, `EmptyState`, `ErrorState`, and `LoadingState`.
- Fixed `Card`, `CardHeader`, `CardContent`, and `CardFooter` rendering inline `<span>` instead of block `<div>`.
- Added formatting utilities (`src/utils/format.ts`) and synchronized version display (`v1.0.2`) in the sidebar footer and Settings panels.

### Backend, Scanner & Database Fixes
- **Managed database state fix**: `src-tauri/src/lib.rs` registers `Arc<Database>` via `app.manage()` so all `State<'_, Arc<Database>>` commands (`start_scan`, `get_scan_history`, etc.) resolve cleanly.
- **White-screen resilience**: Added `ErrorBoundary` and defensive null/invalid backend response handling (`src/test/dashboard-resilience.test.tsx`).
- **Folder hierarchy recovery**: `get_folder_tree` builds nested child hierarchies sorted by size.
- **Explicit duplicate/cleanup workflow**: Explicit user-confirmed cleanup allows Recycle Bin or Quarantine for `DuplicateFiles`, `InstallerFiles`, and `OldDownloads`, while strictly blocking `CleanupMethod::Permanent` for those types.
- **Analyzer, storage, scanner & cleaner recovery**: Improved scan session handling, cancellation, cleanup accounting, and error surfacing.

### Developer Experience & CI
- **Vite Windows watcher fix**: `vite.config.ts` excludes `**/src-tauri/target/**` and `**/src-tauri/**` to prevent `EBUSY: resource busy or locked` errors while preserving frontend hot reload.
- **CI workflow**: Updated `.github/workflows/ci.yml` to run Rust validation and Windows compatibility checks natively on `windows-latest`.
- Added GitHub issue and pull request templates (`.github/ISSUE_TEMPLATE/`, `.github/PULL_REQUEST_TEMPLATE.md`).

### Security & Safety
- `SafetyEngine::is_path_excluded()` enforces user-excluded paths case-insensitively with canonicalization and `\\?\` prefix normalization.
- `SafetyEngine::is_explicit_user_cleanup_allowed()` keeps protected-path, reparse-point, and in-use checks intact and blocks permanent deletion of duplicate, installer, and old-download items.
- Existing controls preserved: TOCTOU identity verification (file index + mtime + BLAKE3 hash), Recycle Bin default, Quarantine with restore, least-privilege Tauri capabilities, restrictive CSP, and zero network crates / offline-only operation.
- All Windows security controls (Smart App Control, WDAC, AppLocker, Defender, Code Integrity) left untouched.

### Version Consistency
- Updated authoritative version to `1.0.2` in `package.json`, `package-lock.json`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json`, `src/layouts/Layout.tsx`, and `src/pages/Settings.tsx`.

---

## Screenshots

Seven genuine screenshots captured from the running Windows desktop application (1618 × 1047, dark theme) are available in `docs/screenshots/`:

| Page | Screenshot |
|------|------------|
| Dashboard | `docs/screenshots/dashboard.png` |
| Drive Analysis | `docs/screenshots/drive-analysis.png` |
| Smart Cleanup | `docs/screenshots/smart-cleanup.png` |
| Duplicate Finder | `docs/screenshots/duplicate-finder.png` |
| Large Files | `docs/screenshots/large-files.png` |
| Scan History | `docs/screenshots/scan-history.png` |
| Settings | `docs/screenshots/settings.png` |

> Note: These screenshots were captured on 2026-12-18 from the `v1.0.1` compact redesign build prior to the `1.0.2` version bump, so `v1.0.1` appears in the sidebar footer and Settings About panel. No fabricated or mockup screenshots are used.

![SpacePilot Dashboard](docs/screenshots/dashboard.png)

---

## Verification Results

| Check | Status | Details |
|-------|--------|---------|
| `npx tsc --noEmit` | PASS | Exit 0 |
| `npx eslint . --ext ts,tsx --report-unused-disable-directives --max-warnings 0` | PASS | Exit 0, 0 warnings |
| `npx vitest run` | PASS | 10 test files / 133 tests passed |
| `npm run build` | PASS | Production Vite bundle built cleanly |
| `cargo fmt --manifest-path src-tauri/Cargo.toml -- --check` | PASS | Exit 0 |
| `cargo check --manifest-path src-tauri/Cargo.toml` | PASS | Exit 0 |
| `cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets` | PASS | Exit 0 (5 pre-existing unused-dependency warnings) |
| `cargo test --manifest-path src-tauri/Cargo.toml` | PASS | 102 passed, 0 failed (19 lib + 5 analyzer + 17 cleanup + 19 database + 7 linux + 31 safety + 4 scanner) |
| Windows x64 release binary & installers (`npx tauri build` / `bundle`) | PASS | `spacepilot.exe` (x64, `0x8664`), MSI (x64, 6.32 MiB), NSIS (4.51 MiB) |
| MSI/NSIS metadata & SHA-256 verification | PASS | Verified via Windows Installer COM, PE header, `Get-FileHash`, and `certutil` |
| Code signing | NOT CONFIGURED | Unsigned (`certificateThumbprint: null`) |
| Interactive MSI/NSIS install → launch → 7-page workflow → uninstall | BLOCKED | Not automatable safely in non-interactive CLI session |

---

## Downloadable Assets

| Asset | Size | SHA-256 |
|-------|------|---------|
| `SpacePilot_1.0.2_x64_en-US.msi` | 6,623,232 bytes (6.32 MiB) | `98583A9D3FC427CE4E8177893751CD45A9E5A03CD3883000589AD50A517BF5B2` |
| `SpacePilot_1.0.2_x64-setup.exe` | 4,733,515 bytes (4.51 MiB) | `4963CEF848E2D28EFF4FB322D5573DA4343DB32EFC9D30041A438154AC35FB10` |
| `SHA256SUMS.txt` | — | Checksum manifest for both installers |

---

## Installation & SHA-256 Verification

> **Unsigned installer notice:** These installers are **not code-signed**. Windows SmartScreen, Smart App Control, or Defender may show an unrecognized-app warning on first run. Do **not** disable Windows security features. Only proceed if you verified the SHA-256 checksums below and trust this release source.

1. Download `SpacePilot_1.0.2_x64_en-US.msi` (per-machine, `ProgramFiles64Folder\SpacePilot`) **or** `SpacePilot_1.0.2_x64-setup.exe` (NSIS, per-user `currentUser` mode with automatic WebView2 bootstrapper if needed).
2. Download `SHA256SUMS.txt` and verify in PowerShell:
   ```powershell
   Get-FileHash .\SpacePilot_1.0.2_x64_en-US.msi -Algorithm SHA256
   Get-FileHash .\SpacePilot_1.0.2_x64-setup.exe -Algorithm SHA256
   ```
3. Run your chosen installer and launch **SpacePilot** from the Start Menu.
4. To uninstall, use **Settings → Apps → Installed apps → SpacePilot → Uninstall**.

---

## System Requirements & Compatibility

- **OS:** Windows 10 (1903+) or Windows 11, x64
- **Runtime:** Microsoft Edge WebView2 Runtime (pre-installed on Windows 11; NSIS bootstraps if missing)
- **Disk:** ~100 MB for the app and local SQLite database
- **Upgrade compatibility:** Backward-compatible with `v1.0.1` SQLite schema and settings.

---

## Remaining Limitations & Pre-Release Gate

- **Unsigned installers** (`NotSigned`); code-signing certificate is not configured.
- **Interactive installer QA pending**: Run install → launch → verify all 7 pages → disposable-folder scan → uninstall for both MSI and NSIS before promoting `v1.0.2` from pre-release to Latest/stable.
- Local SQLite database is stored unencrypted on disk (privacy-first, offline-only).
- 5 pre-existing unused-dependency warnings in `src-tauri/Cargo.toml` (`byte-unit`, `ignore`, `sysinfo`, `thiserror`, `tracing-subscriber`).
