# SpacePilot v1.1.0

**Release date:** 2026-12-21  
**Tag:** `v1.1.0`  
**Status:** Public **Latest release** (promoted at maintainer request). Introduces the real-time scanning & analysis animation engine backed by genuine Rust/Tauri scan telemetry. All 146 frontend tests, 103 Rust tests, TypeScript strict check, ESLint (`--max-warnings 0`), `cargo fmt`, `cargo clippy`, Vite production build, GitHub Actions CI (`50761295670`), and both Windows x64 MSI/NSIS builds with SHA-256 verification passed. Note: installers are **unsigned**, and live Windows GUI walkthrough, fresh scanning-animation screenshots, and interactive MSI/NSIS install/uninstall QA were not executed automatically in the non-interactive build session.

---

## What's New in v1.1.0

### Real-Time Scanning & Analysis Animation Engine
- **Restrained Windows desktop motion system** (`src/design-system.css`): `transform`/`opacity`-only transitions (no layout shifts), honoring both OS `prefers-reduced-motion` and a new persistent **Reduce non-essential animations** toggle in **Settings → General**.
- **Coordinated `ScanActivityPanel`** (used on **Dashboard** and **Drive Analysis**):
  - Animated scanning indicator, active stage badge, drive badge, scan mode, `tabular-nums` live counters, elapsed timer, and prominent **Cancel Scan** button.
  - **Honest indeterminate progress bar**: replaces the previous artificial `files_scanned + 500` calculation with a real indeterminate animation (`aria-valuetext="In progress — total count unknown"`, no fake percentage or `aria-valuenow`).
  - **Live phase stepper**: reflects actual backend stages (`Initializing` → `Discovering` → `Scanning` → `Hashing` (Full/Incremental only) → `Analyzing` → `Saving` → `Completed`).
  - **Current file/folder activity**: file vs. folder icon, middle-truncated path preserving drive root and filename, full-path tooltip, and recent path trail.
  - **Live discovery-rate sparkline**: lightweight SVG `<polyline>` plotted strictly from real backend progress samples (bounded to 60 points — zero Recharts rerender overhead and zero fake data).
  - **Accessible live status**: `role="status"` + `aria-live="polite"` announces summarized stage transitions without flooding screen readers per file.
- **Polished `ScanCompletionBanner`**: honest transitions for `completed` (duration, files, folders, total size, errors, and direct links to Drive Analysis, Duplicate Finder, Large Files, and Smart Cleanup), `cancelled` (partial discovered counts + Scan Again), and `failed` (alert role + Retry).
- **Refined page transitions**:
  - **Dashboard**: highlights the actively scanned drive (`sp-drive-active`) in Storage Utilization and the Connected Drives table.
  - **Drive Analysis**: smooth CSS tab panels (`sp-tab-panel`), animated folder hierarchy expand/collapse (`sp-expand-panel`), and restrained chart animation (automatically disabled under reduced motion or large datasets).
  - **Duplicate Finder / Large Files / Smart Cleanup**: subtle reveal and expand transitions while preserving instantaneous `VirtualList` performance for large datasets.
  - **Layout Header**: shows active scan stage, drive, and live file count; unsubscribes scan listeners cleanly on unmount.

### Real Backend Scan Telemetry & Fixes
- Extended `ScanStage` (`src-tauri/src/models.rs`) with `Discovering`, `Hashing`, and `Saving`.
- Extended `ScanProgress` with backward-compatible optional fields: `current_drive`, `current_is_directory`, `files_per_second`, `bytes_per_second`, `drives_completed`, `total_drives`, `files_hashed`, `timestamp_ms`.
- Fixed multi-drive progress counter resets in `src-tauri/src/scanner/mod.rs` by accumulating base totals across drives.
- Replaced fixed 1,000-file-only progress emission with combined time-based (200ms) and count-based (250-entry) throttling so small scans and slow BLAKE3 hashing stay responsive without flooding the UI.
- Added strict runtime validation (`validateScanProgress`, `validateScanSession`) and client-side 120ms coalescing throttler (`createProgressThrottler`) in `src/utils/scanEvents.ts` that flushes stage transitions immediately.
- Added bounded store caps (`60` activity samples, `5` recent paths) in `src/store/index.ts`.

---

## Verification Results

| Check | Status | Details |
|-------|--------|---------|
| `npx tsc --noEmit` | PASS | Exit 0 |
| `npx eslint . --ext ts,tsx --report-unused-disable-directives --max-warnings 0` | PASS | Exit 0, 0 warnings |
| `npx vitest run` | PASS | 11 test files, 146 passed, 0 failed (includes 13 new animation/event/throttler tests) |
| `npm run build` | PASS | Production Vite bundle built cleanly |
| `cargo fmt --manifest-path src-tauri/Cargo.toml -- --check` | PASS | Exit 0 |
| `cargo check --manifest-path src-tauri/Cargo.toml` | PASS | Exit 0 |
| `cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets` | PASS | Exit 0 (5 pre-existing unused-dependency warnings) |
| `cargo test --manifest-path src-tauri/Cargo.toml` | PASS | 103 passed, 0 failed (includes `test_scan_emits_real_stage_sequence_and_telemetry`) |
| Windows x64 MSI & NSIS build (`cargo build --release` + `tauri bundle`) | PASS | MSI (6.13 MiB, `x64;0`), NSIS (4.33 MiB, `currentUser`), `ProductVersion=1.1.0`, zero bundler warnings |
| SHA-256 verification | PASS | Independently verified via `Get-FileHash` and `certutil` |
| Code signing | NOT CONFIGURED | Unsigned (`NotSigned`, `certificateThumbprint: null`) |
| Live Windows GUI scanning walkthrough & fresh animation screenshots | BLOCKED | Non-interactive CLI session; not fabricated |
| Interactive MSI/NSIS install → launch → uninstall | BLOCKED | Non-interactive CLI session; not fabricated |

---

## Downloadable Assets

| Asset | Size | SHA-256 |
|-------|------|---------|
| `SpacePilot_1.1.0_x64_en-US.msi` | 6,430,720 bytes (6.13 MiB) | `CC19F47AD4A2EF3B0BCDA874852843CB914CA893656A4D0BDA0590B74B21921B` |
| `SpacePilot_1.1.0_x64-setup.exe` | 4,535,507 bytes (4.33 MiB) | `305D9B15F51BEC7F671A7764777171A9475E1AE889138EDDCDE70B6C38EF6A0D` |
| `SHA256SUMS.txt` | — | Checksum manifest for both installers |

---

## Installation & Verification

> **Unsigned installer notice:** These installers are **not code-signed**. Windows SmartScreen, Smart App Control, or Defender may show an unrecognized-app warning on first run. Do **not** disable Windows security features.

```powershell
Get-FileHash .\SpacePilot_1.1.0_x64_en-US.msi -Algorithm SHA256
Get-FileHash .\SpacePilot_1.1.0_x64-setup.exe -Algorithm SHA256
```

Compare against `SHA256SUMS.txt`, run your chosen installer (MSI per-machine or NSIS per-user `currentUser`), and launch **SpacePilot** from the Start Menu.
