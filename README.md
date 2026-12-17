# SpacePilot

**Smart Local Storage Analyzer & Cleaner**

A privacy-first, offline desktop application that helps you understand what's consuming your disk space, identify safe cleanup candidates, and reclaim storage safely — without putting your important files or system at risk.

## Features

### Core Functionality
- **Drive Detection** — Detects local fixed drives with capacity, usage, and filesystem information
- **Filesystem Scanning** — Recursive directory traversal with real-time progress reporting and cancellation
- **Storage Analysis** — Categorizes files by type (images, videos, documents, archives, apps, etc.)
- **Large File Detection** — Identifies files exceeding configurable thresholds
- **Duplicate Finder** — 3-stage algorithm: size grouping → partial BLAKE3 hash → full BLAKE3 verification
- **Smart Recommendations** — Rule-based detection for temporary files, caches, crash dumps, old logs, installers, browser caches, and more
- **Safe Cleanup** — Moves files to Recycle Bin (default) or Quarantine with restore capability
- **Scan History** — Persistent record of all scans, cleanups, and quarantined files

### Safety & Privacy
- **Protected Paths** — System directories, Program Files, user profile critical files are never eligible for cleanup
- **Reparse Point Handling** — Symbolic links, junctions, and mount points are detected and never followed
- **TOCTOU Protection** — File identity verified (inode + modified time + BLAKE3 content hash) immediately before deletion
- **No Auto-Elevation** — Never requests administrator privileges
- **Local-First** — Zero network communication, no telemetry, no accounts required
- **Recycle Bin Default** — Safe deletion via Windows Shell API with undo capability

### User Experience
- **Dark/Light/System Theme** — Persisted preference with OS sync
- **Responsive Layout** — Collapsible sidebar, works on various screen sizes
- **Real-time Progress** — Live scan updates with file count, current path
- **Detailed Explanations** — Every recommendation shows why it was flagged and risk level

## Screenshots

The following genuine screenshot was captured from the running SpacePilot desktop application:

![SpacePilot Dashboard](docs/screenshots/dashboard.png)

### Screenshot status

| Screenshot | Status | Notes |
|------------|--------|-------|
| `docs/screenshots/dashboard.png` | CAPTURED | Genuine screenshot from the running application |
| `docs/screenshots/drive-analysis.png` | BLOCKED | Requires a Windows host with the GUI launched |
| `docs/screenshots/smart-cleanup.png` | BLOCKED | Requires a Windows host with the GUI launched |
| `docs/screenshots/duplicate-finder.png` | BLOCKED | Requires a Windows host with the GUI launched |
| `docs/screenshots/large-files.png` | BLOCKED | Requires a Windows host with the GUI launched |
| `docs/screenshots/scan-history.png` | BLOCKED | Requires a Windows host with the GUI launched |
| `docs/screenshots/settings.png` | BLOCKED | Requires a Windows host with the GUI launched |
| `docs/screenshots/cleanup-preview.png` | BLOCKED | Requires a Windows host with the GUI launched |

The desktop GUI could not be launched in this environment (OpenCode runs in WSL2,
which has no Windows GUI / WebView2 access), so the remaining screenshots could
not be captured. No AI-generated or fake screenshots were manufactured. See
`docs/SCREENSHOT_INDEX.md` for the full capture procedure for a Windows host.

## Installation

See `docs/INSTALLATION.md` for complete installation instructions.

### Quick Start (Development)

```bash
# Clone repository
git clone https://github.com/flerkenstudio/SpacePilot.git
cd SpacePilot

# Install frontend dependencies
npm ci

# Build frontend
npm run build

# Build Rust backend
cd src-tauri
cargo build --release

# Create Tauri bundle (produces .deb, .rpm on Linux)
cargo tauri build
```

## Usage

1. **Launch SpacePilot** — Dashboard shows all drives with usage stats
2. **Select Drives** — Choose which drives to scan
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

Settings are persisted in SQLite and include:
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
- `file_records` — Individual file metadata (with `content_hash` and `file_index`)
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
├── components/ui/       # Reusable UI components
├── layouts/Layout.tsx   # Main layout with sidebar navigation
└── pages/               # 7 main application pages

src-tauri/
├── src/
│   ├── lib.rs           # Tauri app setup, command registration
│   ├── models.rs        # Rust data structures
│   ├── scanner/         # Drive detection, filesystem scanning
│   ├── analyzer/        # Storage analysis, duplicates, recommendations
│   ├── safety/mod.rs    # SafetyEngine with protected paths
│   ├── storage/mod.rs   # Database layer with SQLx
│   ├── cleanup.rs       # CleanupEngine (Recycle Bin/Quarantine/Permanent)
│   └── commands/        # Tauri command handlers
├── migrations/          # SQL schema migrations
├── capabilities/        # Tauri permission capabilities
└── Cargo.toml           # Rust dependencies
```

### Testing

```bash
# Rust tests
cd src-tauri && cargo test

# Frontend tests
npm run test

# Frontend type checking and lint
npm run lint

# Build verification
npm run build && cd src-tauri && cargo build --release && cargo tauri build
```

## Building for Distribution

### Linux (.deb, .rpm)
```bash
cd src-tauri
cargo tauri build
```

Output: `src-tauri/target/release/bundle/deb/` and `src-tauri/target/release/bundle/rpm/`

### Windows Installer (MSI + NSIS)

Windows installers are generated on a Windows host (or via a Windows CI runner).
See `WINDOWS_COMPATIBILITY_AUDIT.md` for exact requirements and blockers.

**Windows packaging status:**
- `src-tauri/icons/icon.ico` (multi-resolution) is present and referenced by
  `tauri.conf.json`.
- Genuine MSI + NSIS installers at version `1.0.1` have been generated and
  SHA-256 validated as build artifacts (`src-tauri/target/release/bundle/`).
  They are attached to the `v1.0.1` GitHub pre-release (not yet published to a
  stable release pending Windows GUI/runtime verification).
- Installers are **not code-signed** (`certificateThumbprint` is `null`). Smart
  App Control / Windows Defender may show a warning for unsigned installers on
  some systems. All Windows security protections (Smart App Control, WDAC,
  AppLocker, Defender) were left intact; none were disabled.

## Documentation

| Document | Description |
|----------|-------------|
| `docs/INSTALLATION.md` | Installation guide |
| `docs/ARCHITECTURE.md` | Technical architecture |
| `docs/FEATURE_TEST_REPORT.md` | Test results and verification |
| `docs/SCREENSHOT_INDEX.md` | Screenshot requirements |
| `docs/TROUBLESHOOTING.md` | Common issues and solutions |
| `BUILD.md` | Detailed build instructions |
| `docs/SECURITY.md` | Security model |
| `WINDOWS_COMPATIBILITY_AUDIT.md` | Windows compatibility status |
| `TEST_REPORT.md` | Detailed test report |
| `CHANGELOG.md` | Versioned change history |
| `LICENSE` | Proprietary license |
| `docs/HANDOVER_AND_CONTINUATION_REPORT.md` | Antigravity handover and OpenCode continuation record |
| `docs/RELEASE_READINESS_AUDIT.md` | Pre-release readiness audit |
| `FINAL_COMPLETION_REPORT.md` | Completion status |

## Roadmap

- [ ] Incremental scanning (resume interrupted, only changed files)
- [ ] Scheduled scans
- [ ] File preview in Duplicate Finder (images, text)
- [ ] Custom cleanup rules (regex/path patterns)
- [ ] Export reports (HTML/CSV)
- [ ] Shell extension (right-click "Analyze with SpacePilot")
- [ ] macOS/Linux GUI support (cross-platform WebView)
- [ ] Plugin API for third-party rules
- [ ] Full accessibility audit (WCAG 2.1 AA)
- [ ] Windows MSI/NSIS installer with code signing

## Security

- **Zero network communication** — Fully offline operation
- **No telemetry/analytics** — No data collection whatsoever
- **Local database only** — SQLite in user data directory
- **No automatic deletion** — User must explicitly select and confirm
- **AI cannot authorize deletion** — Recommendations are advisory only

## License

Proprietary — SpacePilot Team

## Contributing

This is a private project. For internal contributions:
1. Create feature branch from `master`
2. Follow existing code style (Rust `rustfmt`, TypeScript `eslint`)
3. Add tests for new functionality
4. Update documentation
5. Submit PR for review

## Support

For issues, check `docs/TROUBLESHOOTING.md` first, then review the documentation links above.

---

**SpacePilot** — Understand your storage. Clean safely. Stay private.