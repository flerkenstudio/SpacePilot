# SpacePilot Installation Guide

## Overview

SpacePilot is a privacy-first, offline storage analyzer and cleaner for Windows. This guide covers development builds and production installation.

## System Requirements

### Windows (Primary Target)
- Windows 10 (1903+) or Windows 11, x64 architecture
- Microsoft Edge WebView2 Runtime (included with Windows 11; available via `winget install Microsoft.WebView2Runtime` on Windows 10)
- ~100 MB disk space for application and local SQLite database

### Build Prerequisites (Windows)
- **Node.js 18+** and **npm**
- **Rust** (`rustup` stable toolchain, `x86_64-pc-windows-msvc`)
- **Visual Studio 2022 / 2026 Build Tools** with **Desktop development with C++** workload (provides `link.exe` / MSVC linker)
- **Tauri CLI v2** (`@tauri-apps/cli` in `devDependencies` via `npx tauri`)

### Linux (Development / Secondary)
- Ubuntu 24.04+
- Node.js 18+, Rust 1.70+, `build-essential`, `libgtk-3-dev`, `libwebkit2gtk-4.0-dev`

---

## Building from Source (Windows)

### 1. Clone the Repository
```powershell
git clone https://github.com/flerkenstudio/SpacePilot.git
cd SpacePilot
```

### 2. Install Frontend Dependencies
Always run `npm ci` on the target OS so native Rollup binaries (`@rollup/rollup-win32-x64-msvc`) and `.bin/*.cmd` shims match the host platform:
```powershell
npm ci
```

### 3. Build Frontend & Verify Tests
```powershell
npm run lint
npm test
npm run build
```

### 4. Build & Test Rust Backend (MSVC Environment)
Open a **Developer PowerShell for VS** or initialize `vcvars64.bat` before running Cargo commands:
```powershell
cd src-tauri
cargo fmt --check
cargo check
cargo test
```

### 5. Create Windows Installers (MSI / NSIS)
From the repository root (inside the MSVC environment):
```powershell
npx tauri build
```
Output locations:
- Release executable: `src-tauri\target\release\spacepilot.exe`
- MSI installer: `src-tauri\target\release\bundle\msi\SpacePilot_1.1.0_x64_en-US.msi`
- NSIS installer: `src-tauri\target\release\bundle\nsis\SpacePilot_1.1.0_x64-setup.exe`

---

## Production Installation (Windows)

### MSI Installer
1. Obtain `SpacePilot_1.1.0_x64_en-US.msi`
2. Run `msiexec /i SpacePilot_1.1.0_x64_en-US.msi` (or double-click)
3. Launch SpacePilot from the Start menu

### NSIS Installer
1. Obtain `SpacePilot_1.1.0_x64-setup.exe`
2. Run the setup wizard
3. Launch SpacePilot from the Start menu

---

## Uninstallation

- **Windows**: Open **Settings > Apps > Installed apps**, select **SpacePilot**, and click **Uninstall**.
- **Linux (.deb)**: `sudo dpkg -r spacepilot`
- **Linux (.rpm)**: `sudo rpm -e SpacePilot`

## Troubleshooting

See `docs/TROUBLESHOOTING.md` for common build and runtime issues.
