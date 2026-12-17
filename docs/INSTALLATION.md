# SpacePilot Installation Guide

## Overview

SpacePilot is a privacy-first, offline storage analyzer and cleaner for Windows. This guide covers installation for development and production use.

## System Requirements

### Windows (Production)
- Windows 10 (1903+) or Windows 11, x64 architecture
- WebView2 Runtime (included with Windows 11, available for Windows 10)
- ~100 MB disk space for installation

### Linux (Development / Build)
- Ubuntu 24.04+ or compatible WSL2 environment
- Node.js 18+ and npm
- Rust 1.70+ (stable toolchain)
- GTK3 development libraries (`libgtk-3-dev`)
- WebKit2GTK development libraries (`libwebkit2gtk-4.0-dev`)
- Build essentials (`build-essential`)

## Development Installation

### 1. Clone the Repository

```bash
git clone https://github.com/flerkenstudio/SpacePilot.git
cd SpacePilot
```

### 2. Install Frontend Dependencies

```bash
npm ci
```

This installs all dependencies from `package-lock.json`, ensuring reproducible builds.

### 3. Install Rust Toolchain

```bash
# Install rustup
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y

# Configure stable toolchain
source $HOME/.cargo/env
rustup default stable

# Add Windows target (for cross-compilation reference only; Windows build requires Windows host)
rustup target add x86_64-pc-windows-msvc
```

### 4. Install Tauri CLI

```bash
cargo install tauri-cli --version "^2"
```

### 5. Install Linux Build Dependencies (WSL/Ubuntu)

```bash
sudo apt-get update
sudo apt-get install -y build-essential libgtk-3-dev libwebkit2gtk-4.0-dev
```

### 6. Build the Application

```bash
# Build frontend
npm run build

# Build Rust backend
cd src-tauri
cargo build --release

# Create Tauri bundle (produces .deb, .rpm on Linux)
cargo tauri build
```

## Production Installation (Windows)

### MSI Installer
1. Obtain `SpacePilot_1.0.0_x64_en-US.msi` from the build output
2. Run the installer: `msiexec /i SpacePilot_1.0.0_x64_en-US.msi`
3. Launch SpacePilot from the Start menu

### NSIS Installer
1. Obtain `SpacePilot_1.0.0_x64-setup.exe` from the build output
2. Run the installer and follow the wizard
3. Launch SpacePilot from the Start menu

**Note**: Windows installers (MSI/NSIS) can only be generated on a Windows host. Linux builds produce .deb and .rpm packages only.

## Verification

After installation:
1. Launch SpacePilot
2. Verify the Dashboard loads with drive information
3. Navigate to all 7 pages (Dashboard, Drive Analysis, Smart Cleanup, Duplicate Finder, Large Files, Scan History, Settings)
4. Confirm no console errors on startup

## Uninstallation

### Windows
Use Settings > Apps > Installed apps to uninstall SpacePilot.

### Linux (.deb)
```bash
sudo dpkg -r spacepilot
```

### Linux (.rpm)
```bash
sudo rpm -e SpacePilot
```

## Troubleshooting

See `docs/TROUBLESHOOTING.md` for common issues and solutions.
