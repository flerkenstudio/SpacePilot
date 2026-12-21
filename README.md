# SpacePilot

**Privacy-first desktop storage analyzer & cleaner**

SpacePilot helps you understand what's consuming your disk space, identify safe cleanup candidates, and reclaim storage safely — without putting your important files or system at risk. Built with Tauri 2, React 18, TypeScript, and Rust, it runs entirely offline with zero network communication, no telemetry, and no accounts.

[![GitHub release](https://img.shields.io/github/v/release/flerkenstudio/SpacePilot?include_prereleases&label=release)](https://github.com/flerkenstudio/SpacePilot/releases)
[![CI](https://github.com/flerkenstudio/SpacePilot/actions/workflows/ci.yml/badge.svg)](https://github.com/flerkenstudio/SpacePilot/actions/workflows/ci.yml)
[![License: Proprietary](https://img.shields.io/badge/license-Proprietary-blue.svg)](LICENSE)
[![Tauri 2](https://img.shields.io/badge/Tauri-2.0-blue.svg)](https://tauri.app/)
[![Rust](https://img.shields.io/badge/Rust-stable-orange.svg)](https://www.rust-lang.org/)
[![React 18](https://img.shields.io/badge/React-18-61dafb.svg)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.6-blue.svg)](https://www.typescriptlang.org/)

---

## Overview

SpacePilot is a desktop application for intelligent local storage analysis and safe cleanup. It scans your drives, categorizes files by type, detects duplicates and large files, and presents cleanup recommendations with risk levels — giving you full control over what gets removed and where it goes.

All scanning, safety validation, and cleanup execution happen locally on your machine. SpacePilot never uploads your data, never requests administrator privileges, and defaults to the Windows Recycle Bin so deletions are reversible.

---

## Application Preview

The following genuine screenshots were captured from the running SpacePilot desktop application:

![SpacePilot Dashboard](docs/screenshots/dashboard.png)

### Screenshot availability

| Screenshot | Status | Notes |
|------------|--------|-------|
| `docs/screenshots/dashboard.png` | Captured | Genuine screenshot from the running application |
| `docs/screenshots/drive-analysis.png` | Captured | Genuine screenshot from the running application |
| `docs/screenshots/smart-cleanup.png` | Captured | Genuine screenshot from the running application |
| `docs/screenshots/duplicate-finder.png` | Captured | Genuine screenshot from the running application |
| `docs/screenshots/large-files.png` | Captured | Genuine screenshot from the running application |
| `docs/screenshots/scan-history.png` | Captured | Genuine screenshot from the running application |
| `docs/screenshots/settings.png` | Captured | Genuine screenshot from the running application |
| `docs/screenshots/cleanup-preview.png` | BLOCKED | Requires a completed scan + cleanup preview flow; not safely automatable in the current build environment (no fabricated/mockup screenshots used) |

All screenshots were captured from the actual running Windows desktop application at a consistent 1618 × 1047 window size (captured 2026-12-18 prior to the `1.0.2` / `1.1.0` releases, so the UI footer shows `v1.0.1`; updated live scanning-animation captures for `v1.1.0` are pending an interactive GUI session). No AI-generated or fabricated screenshots are used.

---

## Features

### Implemented

| Area | Description |
|------|-------------|
| **Dashboard** | Storage overview, drive list with capacity/usage stats, quick scan actions |
| **Drive Analysis** | Category breakdown, interactive folder tree, extension statistics, large files |
| **Smart Cleanup** | Risk-filtered cleanup recommendations with selection, Recycle Bin / Quarantine options, and confirmations |
| **Duplicate Finder** | Verified duplicate groups via 3-stage BLAKE3 detection (size → partial hash → full hash) |
| **Large Files** | Sortable, filterable list of files exceeding configurable size thresholds |
| **Scan History** | Persistent record of scans, cleanup operations, and quarantined files with restore capability |
| **Settings** | Theme (dark/light/system), scan behavior, excluded paths, cleanup options, privacy settings |

### Safety & Privacy

- **Zero network communication** — Fully offline operation; no telemetry, analytics, accounts, or auto-updaters
- **Protected paths** — System directories, Program Files, ProgramData, and user registry hives are never eligible for cleanup
- **Reparse point protection** — Symbolic links, junctions, and mount points are detected and never followed
- **TOCTOU protection** — File identity (index + modified time + BLAKE3 content hash) verified immediately before every deletion
- **No auto-elevation** — Never requests administrator privileges
- **Recycle Bin default** — Safe deletion via Windows Shell API with undo capability
- **Quarantine with restore** — Recoverable alternative to permanent deletion
- **Explicit confirmation** — Cleanup only proceeds on your explicit selection and confirmation

### Planned (not yet implemented)

- Incremental scanning (resume interrupted scans)
- Scheduled scans via Windows Task Scheduler
- File preview in Duplicate Finder
- Custom cleanup rules (regex/path patterns)
- Export reports (HTML/CSV)
- Shell extension (right-click "Analyze with SpacePilot")
- Code-signed installers
- Full WCAG 2.1 AA accessibility audit

---

## Technology Stack

| Layer | Technology |
|-------|------------|
| Frontend UI | React 18, TypeScript, Vite |
| Styling | Tailwind CSS |
| State management | Zustand |
| Data fetching | TanStack Query |
| Charts | Recharts |
| Icons | Lucide |
| Routing | React Router |
| Desktop framework | Tauri 2 |
| Backend language | Rust |
| Filesystem traversal | WalkDir |
| Parallel processing | Rayon |
| Hashing | BLAKE3 |
| Database | SQLite via SQLx (WAL mode) |

---

## Installation

### End users (download release)

The current release is **v1.1.0 (Latest)**, which adds the real-time scanning & analysis animation engine backed by live Rust/Tauri scan telemetry (`Discovering`, `Scanning`, `Hashing`, `Analyzing`, `Saving`, honest indeterminate progress, live discovery-rate sparkline, and reduced-motion support). Automated frontend checks (146/146 Vitest, TypeScript, ESLint, Vite build), Rust checks (`cargo fmt`, `check`, `clippy`, 103/103 tests), GitHub Actions CI (`50761295670`), and Windows x64 MSI/NSIS builds with SHA-256 verification all pass. Note: installers are unsigned, and interactive GUI/installer QA was not automated in the build environment.

Download installers from the [GitHub Releases page](https://github.com/flerkenstudio/SpacePilot/releases/tag/v1.1.0):

| Asset | Description |
|-------|-------------|
| `SpacePilot_1.1.0_x64_en-US.msi` | Windows x64 MSI installer (6.13 MiB) |
| `SpacePilot_1.1.0_x64-setup.exe` | Windows x64 NSIS installer (4.33 MiB, per-user) |
| `SHA256SUMS.txt` | SHA-256 checksums for the installers |

1. Download the MSI or NSIS installer from the [releases page](https://github.com/flerkenstudio/SpacePilot/releases/tag/v1.1.0).
2. Verify the SHA-256 checksum against `SHA256SUMS.txt` before installing:
   ```powershell
   Get-FileHash .\SpacePilot_1.1.0_x64_en-US.msi -Algorithm SHA256
   Get-FileHash .\SpacePilot_1.1.0_x64-setup.exe -Algorithm SHA256
   ```
3. Run the installer (MSI installs per-machine; NSIS installs per-user in `currentUser` mode).
4. Launch SpacePilot from the Start Menu.

> **Note:** Installers are not code-signed (`certificateThumbprint: null`). Windows SmartScreen, Smart App Control, or Defender may show a warning for unsigned installers on first run. All Windows security protections were left intact during build.

### Developers

```powershell
# Clone repository
git clone https://github.com/flerkenstudio/SpacePilot.git
cd SpacePilot

# Install frontend dependencies
npm ci

# TypeScript strict check
npx tsc --noEmit

# Lint
npm run lint

# Run tests
npm test

# Build frontend for production
npm run build

# Build Rust backend (release)
cd src-tauri
cargo build --release

# Create Tauri bundle (Linux .deb / .rpm; Windows MSI/NSIS requires a Windows host)
cargo tauri build
```

---

## Development

### Project structure

```
src/
├── App.tsx              # App entry, routing, providers
├── main.tsx             # React DOM render
├── index.css            # Tailwind + custom styles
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
│   ├── cleanup.rs       # CleanupEngine (Recycle Bin / Quarantine / Permanent)
│   └── commands/        # Tauri command handlers
├── migrations/          # SQL schema migrations
├── capabilities/        # Tauri permission capabilities
└── Cargo.toml           # Rust dependencies
```

### Testing

```bash
# Frontend tests
npm test

# Rust tests
cd src-tauri && cargo test

# Frontend type check + lint
npm run lint

# Production build
npm run build
```

---

## Security and Privacy

- **No network code** — No HTTP client crates; no data leaves your machine
- **No telemetry** — No analytics, no tracking, no accounts
- **Local database only** — SQLite stored in your user data directory (not encrypted at rest)
- **No automatic deletion** — You must explicitly select and confirm every cleanup
- **AI cannot authorize deletion** — Recommendations are advisory only
- **Windows security intact** — Smart App Control, WDAC, AppLocker, Defender, and execution policy were not modified or disabled

---

## Documentation

| Document | Description |
|----------|-------------|
| `docs/INSTALLATION.md` | Installation guide |
| `docs/ARCHITECTURE.md` | Technical architecture |
| `docs/SECURITY.md` | Security model and controls |
| `docs/FEATURE_TEST_REPORT.md` | Test results and verification |
| `docs/TROUBLESHOOTING.md` | Common issues and solutions |
| `docs/SCREENSHOT_INDEX.md` | Screenshot requirements and capture procedure |
| `BUILD.md` | Detailed build instructions |
| `WINDOWS_COMPATIBILITY_AUDIT.md` | Windows compatibility status |
| `TEST_REPORT.md` | Detailed test report |
| `CHANGELOG.md` | Versioned change history |
| `FINAL_RELEASE_REPORT.md` | Final release report |
| `LICENSE` | Proprietary license |

---

## License

SpacePilot is **proprietary software** (Copyright 2026 SpacePilot Team). Redistribution and use are permitted only with the prior written permission of the SpacePilot Team. The software is provided "as is" without warranty.

See `LICENSE` for full terms. This project is **not** open source and should not be treated as such.

---

## Contributing

This is a private project. For internal contributions:

1. Create a feature branch from `master`
2. Follow existing code style (Rust `rustfmt`, TypeScript `eslint`)
3. Add tests for new functionality
4. Update documentation
5. Submit a pull request for review

---

## Footer

- **Repository:** https://github.com/flerkenstudio/SpacePilot
- **Releases:** https://github.com/flerkenstudio/SpacePilot/releases
- **Issues:** https://github.com/flerkenstudio/SpacePilot/issues
- **Documentation:** See the Documentation table above

---

**SpacePilot** — Understand your storage. Clean safely. Stay private.
