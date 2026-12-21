# SpacePilot v1.1.2

**Release date:** 2026-12-21  
**Tag:** `v1.1.2`  
**Status:** Public **Latest release**. Resolves the scanning UX defects observed in real Windows recordings: horizontal layout overflow, ambiguous/flat throughput chart, crowded status layout, unclear per-drive vs. overall progress, and indeterminate-bar styling under reduced motion. Built via `npx tauri build --bundles msi,nsis --features custom-protocol` with `windows_subsystem = "windows"` (no white screen, no `localhost:1420`, no console window).

---

## What Was Fixed

1. **Responsive Layout & Horizontal Overflow**
   - Added `min-width: 0` across `.sp-page-content`, `.sp-card`, `.sp-card-header`, `.sp-card-content`, `.sp-metric-card`, and `PageHeader` actions (now wrapping cleanly).
   - Adjusted Dashboard 3-column grid breakpoint to `min-[1180px]:grid-cols-3`, `sp-grid-4` 2-column breakpoint to `max-width: 1120px`, and tightened sidebar width (`196px`) and padding (`16px`) at `<= 1280px` for crisp rendering at 1280×720 / 125% DPI through 1920×1080.
   - Wrapped data tables in `w-full min-w-0 overflow-x-auto` so only wide tables scroll horizontally.

2. **Progress Accuracy & Overall vs. Per-Drive Separation**
   - Multi-drive scans now separate **Overall drive progress** (exact `drives_completed / total_drives` fraction) from **Current drive (`C:\`) — Total unknown** (indeterminate).
   - Indeterminate bar shortened (`24%`) and updated under reduced motion to a diagonal striped pattern so active unknown-total scans never appear nearly complete or 100% done.

3. **Rolling Throughput Visualization (No Flat Cumulative Line)**
   - Replaced flattened cumulative-average plotting with `computeThroughputSeries()`, computing genuine rolling 30-second interval rates (`files/s` and `bytes/s`) from consecutive real backend samples.
   - Added Y-axis auto-scaling with readable max/0 ticks, rolling time-window label (`last Xs`), `files/s` ↔ `MB/s` toggle, clear **Cur** vs **Avg** readouts, and honest zero-interval / collecting-samples states.

4. **Compact Scanning Status Hierarchy & File Activity**
   - Reorganized `ScanActivityPanel` into 4 scannable bands: Status/Drive/Cancel header, separated Progress & Phase stepper, 4-cell KPI row (`Discovered`, `Data & Time`, `Hashing`, `Throughput`), and `splitPathParts` filename/parent current activity + rolling chart.

---

## Verification Matrix

| Check | Status | Details |
|-------|--------|---------|
| `npx tsc --noEmit` | **PASS** | Exit 0 |
| `npx eslint . --ext ts,tsx --report-unused-disable-directives --max-warnings 0` | **PASS** | Exit 0, 0 warnings |
| `npx vitest run` | **PASS** | 11 test files, **147 passed, 0 failed** |
| `npm run build` | **PASS** | Production Vite bundle (`dist/assets/index-C2bpqJ4l.js`, `index-Dtla9b-E.css`) |
| `cargo fmt --manifest-path src-tauri/Cargo.toml -- --check` | **PASS** | Exit 0 |
| `cargo check --manifest-path src-tauri/Cargo.toml` | **PASS** | Exit 0 |
| `cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets` | **PASS** | Exit 0 (5 pre-existing unused-dep warnings) |
| `cargo test --manifest-path src-tauri/Cargo.toml` | **PASS** | **103 passed, 0 failed** |
| Production binary check (`spacepilot.exe`) | **PASS** | `18,631,680` B, `PE_MACHINE=0x8664`, `PE_SUBSYSTEM=2` (`WINDOWS_GUI`), embedded `index-C2bpqJ4l.js` & `index-Dtla9b-E.css` |
| **NSIS install → launch → verify → uninstall** | **PASS** | Silent install exit `0`; launched with no Vite server; `WINDOW_TITLE=SpacePilot`; `TCP_1420=0`; child process `msedgewebview2.exe` only (no console); screenshot captured & inspected showing live Dashboard; clean uninstall exit `0` (`EXE_REMOVED=True`) |
| **MSI extraction & binary verification** | **PASS** | `msiexec /a` exit `0`; packaged `spacepilot.exe` verified `PE_SUBSYSTEM=2` with embedded JS & CSS assets |
| MSI interactive per-machine `/i` install | **BLOCKED** | Requires UAC elevation in non-interactive CLI session |
| Automated 4-resolution live scan screenshots | **NOT TESTED** | Non-interactive CLI session (`PrintWindow` under 125% DPI captured cropped physical region of maximized window) |
| Code signing | **NOT CONFIGURED** | Unsigned (`NotSigned`, `certificateThumbprint: null`) |
| SHA-256 verification | **PASS** | Independently verified via `Get-FileHash` and `certutil` |

---

## Downloadable Assets

| Asset | Size | SHA-256 |
|-------|------|---------|
| `SpacePilot_1.1.2_x64_en-US.msi` | 6,631,424 bytes (6.32 MiB) | `448A7A11286AA4B2667FCCD80AABAB00A474A11DE5AB7764F00E43E73C147934` |
| `SpacePilot_1.1.2_x64-setup.exe` | 4,737,737 bytes (4.52 MiB) | `8C748622517A4E0328330A29DA78BFE95B3017D0658060B97FCAC9C76C5E17C8` |
| `SHA256SUMS.txt` | — | Checksum manifest for both installers |

---

## Installation & Verification

> **Unsigned installer notice:** These installers are **not code-signed**. Windows SmartScreen, Smart App Control, or Defender may show an unrecognized-app warning on first run. Do **not** disable Windows security features.

```powershell
Get-FileHash .\SpacePilot_1.1.2_x64_en-US.msi -Algorithm SHA256
Get-FileHash .\SpacePilot_1.1.2_x64-setup.exe -Algorithm SHA256
```

Compare against `SHA256SUMS.txt`, install (NSIS per-user `currentUser` or MSI per-machine `ProgramFiles64Folder\SpacePilot`), and launch **SpacePilot** from the Start Menu.
