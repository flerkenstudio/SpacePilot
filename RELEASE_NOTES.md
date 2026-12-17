# SpacePilot v1.0.1 — Pre-Release

**Release date:** 2026-12-17  
**Tag:** `v1.0.1`  
**Commit:** `3763101`  
**Status:** Pre-release — Windows GUI runtime verification and Windows execution of integration tests remain blocked by the environment (OpenCode runs in WSL with no Windows GUI/WebView2). All automated checks pass; genuine Windows MSI + NSIS installers built and SHA-256 verified.

---

## Overview

SpacePilot is a privacy-first, offline desktop storage analyzer and cleaner built with Tauri 2, React 18, TypeScript, and Rust. v1.0.1 is a patch release focused on critical safety hardening (protected paths, reparse-point handling, TOCTOU file-identity verification), quarantine reliability, Windows build fixes, and release packaging.

---

## Major Highlights

- **Critical safety fixes**: protected-path `\\?\` prefix normalization, ancestor reparse-point checks, stable file-index capture, TOCTOU file-identity verification (file index + mtime + BLAKE3 hash) before every deletion.
- **Quarantine reliability**: strictly relative quarantine paths, cross-drive move fallback, restore validated through the safety engine, `quarantine_records` kept in sync on restore/clear.
- **Windows build unblocked**: `tauri_build::build()` + `build.rs` for resource/manifest embedding; all 16 prior Windows compile errors resolved; `cargo check --target x86_64-pc-windows-msvc` passes.
- **Release packaging**: genuine Windows MSI + NSIS installers at v1.0.1, SHA-256 verified.
- **Release hygiene**: `CHANGELOG.md`, `LICENSE` (Proprietary), `SHA256SUMS.txt`, GitHub CI workflow added.

---

## Feature Improvements

- Safety engine: protected filenames (`NTUSER.DAT*`, `UsrClass.dat*`, `pagefile.sys`, `hiberfil.sys`, `swapfile.sys`), case-insensitive matching, reparse-point rejection before and after canonicalization.
- Cleanup engine: `SHFileOperationW` double-null `pFrom`, `\\?\` stripping before Recycle Bin, cross-volume quarantine fallback.
- Duplicate detection: hard-link-aware reclaimable space via populated `file_index`.
- Content Security Policy replaced the previously null CSP; capabilities scoped to least privilege.

---

## Screenshots

One genuine screenshot is included in the repository (`docs/screenshots/dashboard.png`, captured from the running application). The remaining seven page screenshots could not be captured in this environment (WSL has no Windows GUI/WebView2) and are documented as blocked in `FINAL_RELEASE_REPORT.md`.

![SpacePilot Dashboard](docs/screenshots/dashboard.png)

---

## QA Results

| Check | Result |
|-------|--------|
| `npm ci` | PASS |
| TypeScript strict (`tsc --noEmit`) | PASS — 0 errors |
| ESLint (`--max-warnings 0`) | PASS — 0 errors/warnings |
| Vitest | PASS — 9 files / 128 tests, 0 failed |
| Vite production build | PASS |
| `cargo fmt --check` | PASS |
| `cargo check` | PASS |
| `cargo check --target x86_64-pc-windows-msvc` | PASS |
| `cargo test` | PASS — 94 tests, 0 failed |
| `cargo clippy` | PASS — exit 0 |
| `cargo build --release` | PASS |
| Windows MSI + NSIS (1.0.1) | Built; SHA-256 verified against `SHA256SUMS.txt` |
| Desktop GUI live test | NOT RUN — no Windows GUI available in WSL |
| Windows installer install/launch test | NOT RUN — no Windows host |

See `FINAL_RELEASE_REPORT.md` for the full test matrix and PASS/FAIL/BLOCKED labels.

---

## Security Improvements

- Path canonicalization with `\\?\` prefix normalization prevents protected-path bypass.
- Reparse points (symlinks/junctions/mount points) detected via `symlink_metadata()` and never followed; checked on original and ancestor paths.
- TOCTOU: file identity (index + mtime + BLAKE3 hash) re-verified immediately before Recycle Bin, quarantine, or permanent deletion.
- Recycle Bin default (`SHFileOperationW` + `FOF_ALLOWUNDO`); quarantine with restore; explicit user confirmation required.
- Zero network communication; no telemetry; local SQLite only (not encrypted at rest — documented limitation).
- Tauri capabilities scoped to least privilege; strict Content Security Policy.
- All Windows security controls (Smart App Control, WDAC, AppLocker, Defender, execution policy) left intact; none disabled or bypassed.
- Installers are **not code-signed** (`certificateThumbprint: null`); Smart App Control may warn on first run.

---

## Installation Instructions

### End users (pre-release)
1. Download `SpacePilot_1.0.1_x64-setup.exe` (NSIS) or `SpacePilot_1.0.1_x64_en-US.msi` from the release assets.
2. Run the installer (per-user, currentUser install mode).
3. Launch SpacePilot from the Start Menu.
4. Verify SHA-256 checksums against `SHA256SUMS.txt` before installing.

### Developers
```powershell
git clone https://github.com/flerkenstudio/SpacePilot.git
cd SpacePilot
npm ci
npm run build
cd src-tauri
cargo build --release
```

---

## Compatibility

- **Windows**: Windows 10 (1903+) or Windows 11, x64. WebView2 Runtime (included in Windows 10/11).
- **Linux**: `.deb` and `.rpm` bundles built previously (v1.0.0).
- **RAM**: 4 GB minimum (8 GB recommended for large drives).
- **Disk**: ~100 MB for application + database.

---

## Known Issues

- Windows GUI runtime and Windows integration-test execution could not be performed in this environment (WSL; no Windows GUI; Code Integrity policy on available Windows host). See `FINAL_RELEASE_REPORT.md`.
- Seven genuine screenshots missing (only `dashboard.png` captured).
- Installers unsigned; Smart App Control may show a warning.
- SQLite database not encrypted at rest.
- Stale local tag `v1.0.0` (points to initial commit) not reused.

---

## Downloadable Assets

| Asset | Description | SHA-256 |
|-------|-------------|---------|
| `SpacePilot_1.0.1_x64-en-US.msi` | Windows MSI installer | `123520C64087C10985E596FC739FA3C9DF1125BE0CBCE12A00BBD4F4C222A4AE` |
| `SpacePilot_1.0.1_x64-setup.exe` | Windows NSIS installer | `CE8A3202E2A411F0C9D2C8B9945F48398E6B6EB78442329E5F921B7E5419A218` |
| `SHA256SUMS.txt` | Checksum file for the installers | — |

---

## SHA-256 Verification

```powershell
Get-FileHash SpacePilot_1.0.1_x64_en-US.msi -Algorithm SHA256
Get-FileHash SpacePilot_1.0.1_x64-setup.exe -Algorithm SHA256
```
Compare the output against `SHA256SUMS.txt` (also attached to this release).

---