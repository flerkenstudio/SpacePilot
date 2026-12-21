# SpacePilot v1.1.1 — Critical Windows Installer Fix

**Release date:** 2026-12-21  
**Tag:** `v1.1.1`  
**Status:** Public **Latest release**. Fixes the critical `v1.1.0` Windows installer issues (white screen / `localhost refused to connect` and unwanted black console window on launch). **Verified by actually installing, launching, visually inspecting, and uninstalling the Windows NSIS build without any Vite dev server running.**

> **Important upgrade note:** If you installed `v1.1.0` or `v1.0.2`, please upgrade to **`v1.1.1`**.

---

## Root Causes Fixed

1. **White screen / `ERR_CONNECTION_REFUSED` (`localhost:1420`):**
   - Previous release binaries compiled with plain `cargo build --release` without the Tauri `custom-protocol` feature, causing `spacepilot.exe` to omit embedded `dist/` frontend assets and attempt to load `http://localhost:1420`.
   - **Fix:** Added explicit `custom-protocol = ["tauri/custom-protocol"]` in `src-tauri/Cargo.toml`, updated CI to build with `--features custom-protocol`, and built both installers via the official `npx tauri build --bundles msi,nsis --features custom-protocol` pipeline.
2. **Unwanted black Windows Terminal / console window:**
   - `src-tauri/src/main.rs` was missing `#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]`, causing the release binary to compile with PE subsystem `3` (`WINDOWS_CUI`, console) instead of `2` (`WINDOWS_GUI`, GUI).
   - **Fix:** Added the attribute to `src-tauri/src/main.rs`. Release builds launch purely as a Windows GUI app with zero console window; debug builds (`npm run tauri dev`) retain diagnostics.
3. **Offline privacy hygiene:**
   - Removed external Google Fonts `<link>` tags from `index.html` (CSP-blocked and unnecessary since SpacePilot uses native Windows fonts).

---

## Verification Matrix

| Check | Status | Evidence |
|-------|--------|----------|
| `npx tsc --noEmit` | **PASS** | Exit 0 |
| `npx eslint . --ext ts,tsx --report-unused-disable-directives --max-warnings 0` | **PASS** | Exit 0, 0 warnings |
| `npx vitest run` | **PASS** | 11 test files, 146 passed, 0 failed |
| `npm run build` | **PASS** | Production Vite bundle (`dist/assets/index-_Jvo7WxL.js`, `index-BiC4_CFm.css`) |
| `cargo fmt --manifest-path src-tauri/Cargo.toml -- --check` | **PASS** | Exit 0 |
| `cargo check --manifest-path src-tauri/Cargo.toml` | **PASS** | Exit 0 |
| `cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets` | **PASS** | Exit 0 (5 pre-existing unused-dependency warnings) |
| `cargo test --manifest-path src-tauri/Cargo.toml` | **PASS** | 103 passed, 0 failed |
| Production binary inspection (`spacepilot.exe`) | **PASS** | `18,631,680` B, `PE_MACHINE=0x8664`, `PE_SUBSYSTEM=2` (`WINDOWS_GUI`), embedded `index-_Jvo7WxL.js`, `index-BiC4_CFm.css`, `favicon.svg` |
| **NSIS install → launch → visual check → uninstall** | **PASS** | Silent install exit `0`; launched installed exe with no Vite server; `MainWindowTitle=SpacePilot`; `TCP_1420_ATTEMPTS=0`; child process `msedgewebview2.exe` only (no console); screenshot visually confirmed Dashboard rendering real drives (`C:`, `D:`) and SQLite DB data; clean uninstall exit `0` preserving `%APPDATA%\spacepilot\SpacePilot\data\spacepilot.db` |
| **MSI package extraction & binary verification** | **PASS** | `msiexec /a` exit `0`; packaged `spacepilot.exe` verified `PE_SUBSYSTEM=2`, `18,631,680` B, embedded JS & CSS assets |
| MSI interactive per-machine `/i` install | **BLOCKED** | Per-machine (`ALLUSERS=1`) install requires interactive UAC elevation in non-interactive CLI session |
| Code signing | **NOT CONFIGURED** | Unsigned (`NotSigned`, `certificateThumbprint: null`) |
| SHA-256 verification | **PASS** | Verified independently via `Get-FileHash` and `certutil` |

---

## Downloadable Assets

| Asset | Size | SHA-256 |
|-------|------|---------|
| `SpacePilot_1.1.1_x64_en-US.msi` | 6,631,424 bytes (6.32 MiB) | `FC8981DE156259A6A37B550ABFB4A0D3054139442C7DB3F4B56E23835D40EC24` |
| `SpacePilot_1.1.1_x64-setup.exe` | 4,739,898 bytes (4.52 MiB) | `A5D20EBBD7221ED577F1EDB10A085777950D71125E7C0CD951C9E7AC7346163E` |
| `SHA256SUMS.txt` | — | Checksum manifest for both installers |

---

## Installation & SHA-256 Verification

> **Unsigned installer notice:** These installers are **not code-signed**. Windows SmartScreen, Smart App Control, or Defender may show an unrecognized-app warning on first run. Do **not** disable Windows security features.

```powershell
Get-FileHash .\SpacePilot_1.1.1_x64_en-US.msi -Algorithm SHA256
Get-FileHash .\SpacePilot_1.1.1_x64-setup.exe -Algorithm SHA256
```

Compare against `SHA256SUMS.txt`, run your chosen installer (NSIS per-user `currentUser` or MSI per-machine `ProgramFiles64Folder\SpacePilot`), and launch **SpacePilot** from the Start Menu.
