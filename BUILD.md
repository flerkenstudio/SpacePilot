# SpacePilot Build Guide

## Prerequisites

### Required Software
1. **Node.js 18+** - https://nodejs.org/
2. **Rust 1.70+** - https://rustup.rs/
3. **Visual Studio 2022** with C++ build tools (for Windows targets)
4. **WebView2 Runtime** - Included with Windows 10/11 or install from Microsoft

### Windows-Specific Requirements
- Windows 10 1903+ or Windows 11
- x64 architecture
- **Important**: Windows Application Control policies (AppLocker/WDAC) may block build scripts. See Troubleshooting section.

## Installation

### 1. Install Rust
```powershell
winget install Rustlang.Rustup
# Restart terminal after installation
rustup default stable
```

### 2. Install Node.js Dependencies
```powershell
cd SpacePilot
npm install
```

### 3. Install Tauri CLI (Optional - for development)
```powershell
cargo install tauri-cli --version 2
```

## Building

### Development Mode
```powershell
# Terminal 1: Frontend dev server
npm run dev

# Terminal 2: Tauri app (after frontend compiles)
$env:PATH += ";$env:USERPROFILE\.cargo\bin"
cargo tauri dev
```

### Production Build
```powershell
# Build frontend
npm run build

# Build Rust backend
$env:PATH += ";$env:USERPROFILE\.cargo\bin"
cd src-tauri
cargo build --release

# Create installer (requires Tauri CLI)
cargo tauri build
```

## Output Locations

- **Development binary**: `src-tauri/target/debug/spacepilot.exe`
- **Release binary**: `src-tauri/target/release/spacepilot.exe`
- **Installer**: `src-tauri/target/release/bundle/msi/SpacePilot_1.0.0_x64_en-US.msi`
- **NSIS installer**: `src-tauri/target/release/bundle/nsis/SpacePilot_1.0.0_x64-setup.exe`

## Troubleshooting

### Windows Application Control Policy Blocks Build

**Symptoms:**
- `error: failed to run custom build command for \`proc-macro2\``
- `An Application Control policy has blocked this file. (os error 4551)`
- Native binding errors for `@tauri-apps/cli`

**Cause:** Windows Code Integrity policy (Policy ID: `{0283ac0f-fff1-49ae-ada1-8a933130cad6}`) requires Enterprise signing level. Cargo build scripts are unsigned, generated executables compiled at build time from Rust source, so they cannot meet the signing requirement. Confirmed via Microsoft-Windows-CodeIntegrity/Operational Event ID 3077 on 3 machines.

**Solutions:**
1. **Use a machine without Code Integrity restrictions** for building
2. **Request IT administrator exception** for code integrity policy `{0283ac0f-fff1-49ae-ada1-8a933130cad6}` to allow Cargo build directories:
   - `%USERPROFILE%\.cargo\*`
   - `%TEMP%\cargo-install*`
   - Project `target\debug\build\*`
3. **Pre-built binaries**: Download from releases page

### Missing Visual Studio Components
```powershell
# Install Visual Studio Build Tools
winget install Microsoft.VisualStudio.2022.BuildTools --override "--add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
```

### WebView2 Issues
```powershell
# Install WebView2 Runtime if not present
winget install Microsoft.WebView2Runtime
```

### Database Migration Errors
```powershell
# Delete database and restart
# Location: %APPDATA%\SpacePilot\spacepilot.db
Remove-Item "$env:APPDATA\SpacePilot\spacepilot.db" -Force
```

## Project Structure

```
SpacePilot/
├── src/                    # React frontend
│   ├── components/         # Reusable UI components
│   ├── pages/              # Page components
│   ├── layouts/            # Layout components
│   ├── hooks/              # Custom React hooks
│   ├── services/           # API services
│   ├── store/              # Zustand state management
│   ├── types/              # TypeScript types
│   └── utils/              # Utility functions
├── src-tauri/              # Rust backend
│   ├── src/
│   │   ├── commands/       # Tauri command handlers
│   │   ├── scanner/        # Filesystem scanner
│   │   ├── analyzer/       # Storage analyzer
│   │   ├── safety/         # Safety engine
│   │   ├── storage/        # Database layer
│   │   ├── models/         # Data models
│   │   └── lib.rs          # Main entry point
│   ├── migrations/         # SQL migrations
│   ├── capabilities/       # Tauri permissions
│   └── Cargo.toml          # Rust dependencies
├── public/                 # Static assets
└── package.json            # Node dependencies
```

## Architecture Overview

### Frontend (React + TypeScript)
- **State Management**: Zustand with persistence
- **Routing**: React Router v6
- **Styling**: Tailwind CSS
- **Charts**: Recharts
- **Icons**: Lucide React

### Backend (Rust + Tauri 2)
- **Filesystem Scanning**: WalkDir with parallel processing (Rayon)
- **Duplicate Detection**: Staged hashing (size → partial BLAKE3 → full BLAKE3)
- **Database**: SQLite via SQLx with migrations
- **Safety**: Centralized path validation, protected directory detection
- **Cleanup**: Recycle Bin integration via Windows Shell API

### Security Features
- Path canonicalization and validation
- Protected directory allowlist (Windows, Program Files, etc.)
- Reparse point detection and blocking
- File identity verification before deletion
- No automatic privilege elevation
- Recycle Bin as default deletion method
- Local-first architecture (no network required)

## Configuration

### Tauri Config (`src-tauri/tauri.conf.json`)
- Window size: 1280x800 minimum 1024x700
- Plugins: dialog, fs, opener, shell
- Windows bundle: NSIS + MSI installers

### Database Schema

Migrations in `src-tauri/migrations/`:
- `20241215000001_initial_schema.sql` — 8 tables: scan_sessions, file_records, folder_records, recommendations, cleanup_operations, cleanup_items, quarantine_records, user_settings
- `20241216000002_add_content_hash_and_file_index.sql` — Adds `content_hash` and `file_index` columns to `file_records` for TOCTOU protection and hard-link awareness

## Development Commands

```powershell
# Frontend only
npm run dev          # Start Vite dev server
npm run build        # Build for production
npm run preview      # Preview production build

# Backend only
cd src-tauri
cargo build          # Debug build
cargo build --release # Release build
cargo test           # Run tests
cargo check          # Type check only

# Tauri
cargo tauri dev      # Development with hot reload
cargo tauri build    # Production build + installer
```

## Known Limitations

1. **Windows Only**: Currently targets Windows 10/11 x64
2. **Admin Rights**: Some system directories require elevation (handled gracefully)
3. **AppLocker**: Build may fail on corporate machines with strict policies
4. **Large Drives**: First scan of multi-TB drives may take several minutes
5. **Network Drives**: Scanning network drives is disabled by default

## Future Improvements

1. **Incremental Scanning**: Resume interrupted scans
2. **Scheduled Scans**: Background scanning with notifications
3. **Cloud Sync**: Optional settings sync (opt-in)
4. **Plugin System**: Custom cleanup rules
5. **macOS/Linux**: Cross-platform support
6. **Accessibility**: Full WCAG 2.1 AA compliance
7. **Database Encryption**: SQLCipher for sensitive environments

## Support

For issues:
1. Check this guide's Troubleshooting section
2. Review Tauri documentation: https://tauri.app/
3. Check Rust compiler version: `rustc --version`
4. Verify Node.js version: `node --version`

## License

Proprietary - SpacePilot Team
