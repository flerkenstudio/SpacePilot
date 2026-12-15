# SpacePilot

**Smart Local Storage Analyzer & Cleaner for Windows**

A privacy-first, offline desktop application that helps you understand what's consuming your disk space, identify safe cleanup candidates, and reclaim storage safely — without putting your important files or Windows installation at risk.

## Features

### Core Functionality
- **Drive Detection** — Detects all local fixed drives with capacity, usage, and filesystem information
- **Filesystem Scanning** — Parallel, recursive directory traversal with real-time progress reporting
- **Storage Analysis** — Categorizes files by type (images, videos, documents, archives, apps, etc.)
- **Large File Detection** — Identifies files exceeding configurable thresholds (100MB, 500MB, 1GB, 5GB+)
- **Duplicate Finder** — 3-stage algorithm: size grouping → partial BLAKE3 hash → full BLAKE3 verification
- **Smart Recommendations** — Rule-based detection for temporary files, caches, crash dumps, old logs, installers, browser caches, and more
- **Safe Cleanup** — Moves files to Recycle Bin (default) or Quarantine with restore capability
- **Scan History** — Persistent record of all scans, cleanups, and quarantined files

### Safety & Privacy
- **Protected Paths** — Windows system directories, Program Files, user profile critical files are never eligible for cleanup
- **Reparse Point Handling** — Symbolic links, junctions, and mount points are detected and never followed
- **TOCTOU Protection** — File identity verified (inode + modified time) immediately before deletion
- **No Auto-Elevation** — Never requests administrator privileges
- **Local-First** — Zero network communication, no telemetry, no accounts required
- **Recycle Bin Default** — Safe deletion via Windows Shell API with `FOF_ALLOWUNDO`

### User Experience
- **Dark/Light/System Theme** — Persisted preference with OS sync
- **Responsive Layout** — Collapsible sidebar, works on various screen sizes
- **Real-time Progress** — Live scan updates with file count, current path, estimated time
- **Accessible UI** — ARIA labels, keyboard navigation, semantic HTML
- **Detailed Explanations** — Every recommendation shows why it was flagged and risk level

## Architecture

```
SpacePilot/
├── src/                          # React Frontend (TypeScript)
│   ├── components/ui/            # Reusable UI components (Button, Card, Badge, Progress, etc.)
│   ├── pages/                    # 7 main pages (Dashboard, DriveAnalysis, SmartCleanup, DuplicateFinder, LargeFiles, ScanHistory, Settings)
│   ├── layouts/                  # Main layout with navigation
│   ├── hooks/                    # Custom hooks (useTheme)
│   ├── services/                 # Tauri API wrappers
│   ├── store/                    # Zustand state management with persistence
│   ├── types/                    # TypeScript interfaces (snake_case for Rust compatibility)
│   └── utils/                    # Formatters, helpers
├── src-tauri/                    # Rust Backend
│   ├── src/
│   │   ├── commands/             # Tauri command handlers (drives, scanner, analyzer, recommendations, cleaner, history, settings)
│   │   ├── scanner/              # Drive detection, filesystem scanning, progress tracking
│   │   ├── analyzer/             # Storage analysis, duplicates, recommendations
│   │   ├── safety/               # Safety engine with protected paths
│   │   ├── storage/              # SQLite database layer (SQLx)
│   │   ├── models/               # Rust data models
│   │   └── lib.rs                # Main entry point
│   ├── migrations/               # SQL schema migrations
│   └── Cargo.toml
├── public/                       # Static assets
└── package.json                  # Node dependencies
```

### Technology Stack
- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, Zustand, React Router
- **Backend**: Rust, Tauri 2, Tokio, Rayon, WalkDir, BLAKE3, SQLx (SQLite)
- **Database**: SQLite with WAL mode, versioned migrations
- **Desktop**: WebView2 (Windows), native OS integration

## Screenshots

*Dashboard* — Storage overview, drive list, quick actions  
*Drive Analysis* — Category breakdown, folder tree, extensions, large files  
*Smart Cleanup* — Recommendations with risk levels, selection, safe cleanup  
*Duplicate Finder* — Verified duplicate groups with file comparison  
*Large Files* — Sortable, filterable large file list  
*Scan History* — Past scans, cleanup operations, quarantine records  
*Settings* — Theme, scan behavior, cleanup options, privacy info

## Installation

### Prerequisites
- Windows 10 (1903+) or Windows 11, x64
- [Visual Studio 2022 Build Tools](https://visualstudio.microsoft.com/downloads/#build-tools-for-visual-studio-2022) with C++ workload
- [Rust](https://rustup.rs/) (stable toolchain)
- [Node.js 18+](https://nodejs.org/)

### Development Setup
```bash
# Clone repository
git clone https://github.com/flerkenstudio/SpacePilot.git
cd SpacePilot

# Install frontend dependencies
npm install

# Build frontend
npm run build

# Build Rust backend (requires Rust toolchain)
cd src-tauri
cargo build --release

# Or run development mode with hot reload
cargo tauri dev
```

### Production Build
```bash
# Build everything and create installer
cargo tauri build

# Output:
# src-tauri/target/release/bundle/msi/SpacePilot_1.0.0_x64_en-US.msi
# src-tauri/target/release/bundle/nsis/SpacePilot_1.0.0_x64-setup.exe
```

## Usage

1. **Launch SpacePilot** — Dashboard shows all drives with usage stats
2. **Select Drives** — Choose which drives to scan (fixed drives only by default)
3. **Start Scan** — Click "Scan All Drives" or "Scan Selected"
4. **Analyze Results** — Browse Drive Analysis, Large Files, Duplicate Finder
5. **Review Recommendations** — Smart Cleanup shows categorized suggestions with risk levels
6. **Clean Up** — Select items, choose Recycle Bin (recommended) or Quarantine, confirm
7. **History** — View past scans, cleanup operations, restore from quarantine if needed

## Safety Model

| Risk Level | Meaning | Cleanup Allowed |
|------------|---------|-----------------|
| 🟢 Green | Recognized cleanup candidate with validated safety rules | Yes (default) |
| 🟡 Yellow | User review required — may be in use or recently created | Yes (with confirmation) |
| 🔴 Red | Protected or unsafe — system files, in-use, unverified | Never |

**Protected paths include:** `C:\Windows`, `C:\Program Files`, `C:\Program Files (x86)`, `C:\ProgramData`, user profile registry hives (`NTUSER.DAT`), and critical system directories.

## Configuration

Settings are persisted in SQLite (`%APPDATA%\SpacePilot\spacepilot.db`) and include:
- Theme (dark/light/system)
- Scan behavior (hidden files, system dirs, removable/network drives)
- Large file thresholds
- Excluded paths
- Cleanup method (Recycle Bin / Quarantine)
- Quarantine size limit
- Privacy options

## Database Schema

Key tables:
- `scan_sessions` — Scan metadata
- `file_records` — Individual file metadata
- `folder_records` — Directory tree with computed sizes
- `recommendations` — Cleanup suggestions
- `cleanup_operations` — Cleanup history
- `cleanup_items` — Per-file cleanup results
- `quarantine_records` — Restorable files
- `user_settings` — Preferences

## Development

### Project Structure
```
src/
├── App.tsx              # App entry, routing, providers
├── main.tsx             # React DOM render
├── index.css            # Tailwind + custom styles
├── types/index.ts       # Shared TypeScript interfaces
├── store/index.ts       # Zustand store with persistence
├── hooks/useTheme.ts    # Theme management
├── services/api.ts      # Tauri invoke wrappers
├── components/ui/       # Button, Card, Badge, Input, Select, Progress, Toaster
├── layouts/Layout.tsx   # Main layout with sidebar navigation
└── pages/               # Dashboard, DriveAnalysis, SmartCleanup, DuplicateFinder, LargeFiles, ScanHistory, Settings

src-tauri/
├── src/
│   ├── lib.rs           # Tauri app setup, command registration
│   ├── models.rs        # Rust data structures
│   ├── scanner/         # drive.rs, mod.rs, progress.rs
│   ├── analyzer/        # mod.rs, storage.rs, duplicates.rs, recommendations.rs
│   ├── safety/mod.rs    # SafetyEngine with protected paths
│   ├── storage/mod.rs   # Database layer with SQLx
│   ├── cleanup.rs       # CleanupEngine with Recycle Bin/Quarantine
│   └── commands/        # Tauri command handlers
├── migrations/          # SQL schema (20241215000001_initial_schema.sql)
└── Cargo.toml
```

### Adding New Cleanup Rules
1. Add detection function in `src-tauri/src/analyzer/recommendations.rs`
2. Register in `generate_recommendations()`
3. Add recommendation type to `RecommendationType` enum (both Rust and TypeScript)
4. Update UI in `src/pages/SmartCleanup.tsx` for filtering/display

### Testing
```bash
# Rust tests
cd src-tauri && cargo test

# Frontend type checking
npm run lint

# Build verification
npm run build && cd src-tauri && cargo build --release
```

## Building for Distribution

### Windows Installer (MSI + NSIS)
```bash
# Requires: WiX Toolset (for MSI), NSIS
cargo tauri build
```

Output: `src-tauri/target/release/bundle/`

### Portable Binary
```bash
cargo build --release --target x86_64-pc-windows-msvc
# Binary: src-tauri/target/release/spacepilot.exe
```

## Troubleshooting

### Build Failures
- **AppLocker/WDAC blocks build scripts** — Use machine without application control policies, or add exceptions for `%USERPROFILE%\.cargo\*` and project `target\debug\build\*`
- **Missing Visual Studio components** — Install "Desktop development with C++" workload
- **Rust version** — Ensure `rustc --version` shows 1.70+

### Runtime Issues
- **Drive not detected** — Check if drive is mounted and accessible
- **Scan slow on large drives** — First scan indexes all files; subsequent scans can use incremental mode (planned)
- **Files not in Recycle Bin** — Verify `SHFileOperation` succeeded; check quota limits

## Roadmap

- [ ] Incremental scanning (resume interrupted, only changed files)
- [ ] Scheduled scans via Windows Task Scheduler
- [ ] File preview in Duplicate Finder (images, text)
- [ ] Custom cleanup rules (regex/path patterns)
- [ ] Export reports (HTML/CSV)
- [ ] Shell extension (right-click "Analyze with SpacePilot")
- [ ] macOS/Linux support (cross-platform filesystem abstraction)
- [ ] Plugin API for third-party rules
- [ ] Full accessibility audit (WCAG 2.1 AA)

## Security

- **Zero network communication** — Fully offline operation
- **No telemetry/analytics** — No data collection whatsoever
- **Local database only** — SQLite in user profile directory
- **Code signing ready** — Configure `tauri.conf.json` with certificate
- **SBOM generation** — `cargo cyclonedx` for supply chain transparency

## License

Proprietary — SpacePilot Team

## Contributing

This is a private project. For internal contributions:
1. Create feature branch from `main`
2. Follow existing code style (Rust `rustfmt`, TypeScript `eslint`)
3. Add tests for new functionality
4. Update documentation
5. Submit PR for review

## Support

For issues, check:
- [Build Guide](BUILD.md) — Detailed build instructions
- [Architecture](ARCHITECTURE.md) — Technical deep-dive
- [Security](SECURITY.md) — Security model details
- [Completion Report](COMPLETION_REPORT.md) — Implementation status

---

**SpacePilot** — Understand your storage. Clean safely. Stay private.