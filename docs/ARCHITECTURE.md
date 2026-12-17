# SpacePilot Architecture

## System Overview

SpacePilot is a desktop application built with React (frontend) and Rust/Tauri 2 (backend). It follows a local-first, privacy-first architecture with zero network communication.

```
┌─────────────────────────────────────────────────────────────┐
│                    SpacePilot Desktop App                   │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐     │
│  │   React 18   │  │   Tauri 2    │  │   WebView2   │     │
│  │   Frontend   │◄──┤   Core      │◄──┤   (Windows)  │     │
│  │  (TypeScript)│  │   (Rust)     │  │              │     │
│  └──────────────┘  └──────────────┘  └──────────────┘     │
│         │                  │                  │            │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐     │
│  │  Zustand     │  │   Safety     │  │   SQLite     │     │
│  │   Store      │  │   Engine     │  │   (WAL mode) │     │
│  └──────────────┘  └──────────────┘  └──────────────┘     │
└─────────────────────────────────────────────────────────────┘
```

## Frontend Architecture

### Technology Stack
- React 18 with TypeScript (strict mode)
- Vite 6 (build tool and dev server)
- Tailwind CSS (styling)
- Zustand (state management with `localStorage` persistence for UI preferences)
- React Router v7 (`BrowserRouter`, 7 routes + `*` fallback to `/`)
- TanStack Query (query caching)
- Recharts (data visualization)
- Lucide React (icons)
- Vitest 5 + Testing Library (unit and regression testing)

### Directory Structure
```
src/
├── App.tsx              # App entry, routing (* fallback), startup settings sync
├── main.tsx             # React DOM render
├── index.css            # Tailwind + custom styles
├── types/index.ts       # Shared TypeScript interfaces (snake_case)
├── store/index.ts       # Zustand store with persistence
├── hooks/useTheme.ts    # Theme management (dark/light/system)
├── services/api.ts      # Tauri invoke & event wrappers
├── components/ui/       # Reusable UI components (VirtualList, Button, Card, etc.)
├── layouts/Layout.tsx   # Main layout, sidebar navigation, global scan listeners, error banner
└── pages/               # 7 main application pages
```

### Pages
| Route | Component | Purpose |
|-------|-----------|---------|
| `/` | `Dashboard` | Storage overview, drive list, quick scan actions, last scan summary |
| `/drives` | `DriveAnalysis` | Drive detection, scan initiation, category breakdown, folder tree, extension stats |
| `/cleanup` | `SmartCleanup` | Risk-filtered recommendations, immutable selection, confirmation modal |
| `/duplicates` | `DuplicateFinder` | Verified duplicate groups, hard-link awareness, preview/open folder, cleanup workflow |
| `/large-files` | `LargeFiles` | Large file detection, sorting, threshold filtering, open containing folder |
| `/history` | `ScanHistory` | Scan sessions, cleanup operations, quarantine records & restore |
| `/settings` | `Settings` | Theme, scan behavior, excluded paths validation, database maintenance |

## Backend Architecture

### Technology Stack
- Rust (Edition 2021) with `tauri-build = "2.0"`
- Tauri 2 (desktop framework, tightened capabilities, explicit CSP)
- Tokio (async runtime)
- Rayon (parallel processing)
- WalkDir (filesystem traversal)
- BLAKE3 (streaming content hashing)
- SQLx (SQLite database with compile-time/runtime migrations)
- `windows` crate v0.58 (Win32 API, `#[cfg(target_os = "windows")]`)

### Directory Structure
```
src-tauri/
├── build.rs             # Calls tauri_build::build()
├── src/
│   ├── lib.rs           # Tauri app setup, 24 command handlers
│   ├── main.rs          # Entry point
│   ├── models.rs        # Rust data structures
│   ├── scanner/         # Drive detection, filesystem scanning
│   │   ├── drive.rs     # Win32 drive enumeration (Windows)
│   │   ├── mod.rs       # Scanner, WalkDir, UserSettings enforcement, progress updates
│   │   └── progress.rs  # ProgressTracker with periodic updates
│   ├── analyzer/        # Storage analysis, duplicates, recommendations
│   │   ├── mod.rs       # Analyzer facade
│   │   ├── duplicates.rs # 3-stage BLAKE3 duplicate detection (hard-link aware)
│   │   ├── recommendations.rs # Rule-based cleanup recommendations
│   │   └── storage.rs   # Folder tree, extension stats queries
│   ├── safety/mod.rs    # SafetyEngine with \\?\ normalization, reparse & exclusion checks
│   ├── storage/mod.rs   # SQLite database layer (SQLx, WAL mode, chunked queries)
│   ├── cleanup.rs       # CleanupEngine (Recycle Bin, Quarantine, Permanent, Restore)
│   └── commands/        # Tauri command handlers (drives, scanner, analyzer, cleaner, recommendations, settings, history)
├── migrations/          # SQL schema migrations (1-3)
├── capabilities/        # Tauri permission capabilities (default.json)
├── icons/               # App icons (32x32, 128x128, 128x128@2x, icon.png, icon.ico)
└── Cargo.toml           # Rust dependencies
```

### Data Flow

1. **Scan**: User selects drives → `start_scan` command → `Scanner.scan_drives()` enforces `UserSettings` (`excluded_paths`, `scan_hidden_files`, `scan_system_files`) → WalkDir traversal (`follow_links(false)`) → `FileRecord` (with `file_index` via `GetFileInformationByHandle` and BLAKE3 `content_hash`) / `FolderRecord` inserted into SQLite → `scan-progress` events emitted to `Layout.tsx`.
2. **Analyze**: `analyze_storage` / `find_duplicates` / `generate_recommendations` → SQL queries on `file_records` → 3-stage BLAKE3 hashing → Results returned to frontend.
3. **Cleanup**: User selects items and confirms → `cleanup_files` command → `SafetyEngine::validate_cleanup_path()` + `is_cleanup_allowed()` → `CleanupEngine::verify_file_identity()` → Cleanup method (Recycle Bin / Quarantine / Permanent) → Results recorded in `cleanup_operations` / `cleanup_items` / `quarantine_records`.
4. **Restore**: `restore_from_quarantine` → `SafetyEngine` validates `original_path` → Moves file back from quarantine (with cross-drive fallback) → Deletes `quarantine_records` row in SQLite.

### Database Schema

Local SQLite database with WAL mode (`PRAGMA journal_mode=WAL`), versioned migrations:

| Migration | Description |
|-----------|-------------|
| `20241215000001` | Initial schema: 8 tables with FK constraints, CASCADE deletes, indexes |
| `20241216000002` | Adds `content_hash` and `file_index` columns to `file_records` |
| `20241216000003` | Adds `scan_type` column to `scan_sessions` |

Core tables: `scan_sessions`, `file_records`, `folder_records`, `recommendations`, `cleanup_operations`, `cleanup_items`, `quarantine_records`, `user_settings`.

## Security & Platform Properties

- **Zero network communication**: No HTTP client crates, no telemetry, no cloud sync.
- **Local-only SQLite storage**: Stored on device (not encrypted at rest).
- **No auto-elevation**: Never requests administrator privileges.
- **No automatic deletion**: User must explicitly select items and confirm (respecting `settings.confirm_before_cleanup`).
- **Tauri CSP & Capabilities**: Explicit CSP configured in `tauri.conf.json`; `capabilities/default.json` grants `core:default`, `dialog:default`, `opener:default`, `shell:default`, and `shell:allow-open` without `fs:allow-write*`, `fs:allow-remove*`, or `shell:allow-execute`.
