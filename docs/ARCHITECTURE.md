# SpacePilot Architecture

## System Overview

SpacePilot is a desktop application built with React (frontend) and Rust/Tauri (backend). It follows a local-first, privacy-first architecture with zero network communication.

```
┌─────────────────────────────────────────────────────────────┐
│                    SpacePilot Desktop App                   │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐     │
│  │   React      │  │   Tauri 2    │  │   WebView2   │     │
│  │   Frontend   │◄──┤   Core      │◄──┤   (Windows)  │     │
│  │  (TypeScript)│  │   (Rust)     │  │              │     │
│  └──────────────┘  └──────────────┘  └──────────────┘     │
│         │                  │                  │            │
│         │                  │                  │            │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐     │
│  │  Zustand     │  │   Safety     │  │   SQLite     │     │
│  │   Store      │  │   Engine     │  │   (WAL mode) │     │
│  └──────────────┘  └──────────────┘  └──────────────┘     │
└─────────────────────────────────────────────────────────────┘
```

## Frontend Architecture

### Technology Stack
- React 18 with TypeScript
- Vite (build tool and dev server)
- Tailwind CSS (styling)
- Zustand (state management with localStorage persistence)
- React Router v7 (client-side routing)
- TanStack Query (server state management)
- Recharts (data visualization)
- Lucide React (icons)
- Vitest (testing)

### Directory Structure
```
src/
├── App.tsx              # App entry, routing, providers
├── main.tsx             # React DOM render
├── index.css            # Tailwind + custom styles
├── types/index.ts       # Shared TypeScript interfaces (snake_case)
├── store/index.ts       # Zustand store with persistence
├── hooks/useTheme.ts    # Theme management (dark/light/system)
├── services/api.ts      # Tauri invoke wrappers
├── components/ui/       # Reusable UI components
├── layouts/Layout.tsx   # Main layout with sidebar navigation
└── pages/               # 7 main application pages
```

### Pages
| Route | Component | Purpose |
|-------|-----------|---------|
| `/` | Dashboard | Storage overview, drive list, quick actions |
| `/drives` | DriveAnalysis | Drive detection, scan initiation, category breakdown |
| `/cleanup` | SmartCleanup | Recommendations, selection, safe cleanup workflow |
| `/duplicates` | DuplicateFinder | Verified duplicate groups, hard-link awareness |
| `/large-files` | LargeFiles | Large file detection, sorting, filtering |
| `/history` | ScanHistory | Scan sessions, cleanup operations, quarantine records |
| `/settings` | Settings | Theme, scan behavior, database maintenance |

## Backend Architecture

### Technology Stack
- Rust 1.70+ (Edition 2021)
- Tauri 2 (desktop framework)
- Tokio (async runtime)
- Rayon (parallel processing)
- WalkDir (filesystem traversal)
- BLAKE3 (content hashing)
- SQLx (SQLite database)
- `windows` crate (Win32 API, Windows only)

### Directory Structure
```
src-tauri/
├── src/
│   ├── lib.rs           # Tauri app setup, command registration
│   ├── main.rs          # Entry point
│   ├── models.rs        # Rust data structures
│   ├── scanner/         # Drive detection, filesystem scanning
│   │   ├── drive.rs     # Win32 drive enumeration (Windows)
│   │   ├── mod.rs       # Scanner, WalkDir, progress tracking
│   │   └── progress.rs  # ProgressTracker with periodic updates
│   ├── analyzer/        # Storage analysis, duplicates, recommendations
│   │   ├── mod.rs       # Analyzer facade
│   │   ├── duplicates.rs # 3-stage BLAKE3 duplicate detection
│   │   ├── recommendations.rs # Rule-based cleanup recommendations
│   │   └── storage.rs   # Folder tree, extension stats queries
│   ├── safety/mod.rs    # SafetyEngine with protected paths
│   ├── storage/mod.rs   # SQLite database layer (SQLx)
│   ├── cleanup.rs       # CleanupEngine (Recycle Bin/Quarantine/Permanent)
│   └── commands/        # Tauri command handlers
│       ├── drives.rs
│       ├── scanner.rs
│   │   ├── analyzer.rs
│   │   ├── cleaner.rs
│   │   ├── recommendations.rs
│   │   ├── settings.rs
│   │   ├── history.rs
│   │   └── mod.rs
├── migrations/          # SQL schema migrations
├── capabilities/        # Tauri permission capabilities
└── Cargo.toml           # Rust dependencies
```

### Data Flow

1. **Scan**: User selects drives → `start_scan` command → `Scanner.scan_drives()` → WalkDir traversal → FileRecord/FolderRecord inserted into SQLite → Progress events emitted via Tauri events

2. **Analyze**: `analyze_storage` / `find_duplicates` / `generate_recommendations` → SQL queries on `file_records` → BLAKE3 hashing → Results returned to frontend

3. **Cleanup**: User selects items → `cleanup_files` command → `SafetyEngine` validation → `validate_cleanup_path()` → `verify_file_identity()` → Cleanup method (Recycle Bin / Quarantine / Permanent) → Results recorded in database

4. **Restore**: `restore_from_quarantine` → Move file from quarantine to original path → Database record updated

### Database Schema

SQLite with WAL mode, versioned migrations:

| Migration | Description |
|-----------|-------------|
| 20241215000001 | Initial schema: 8 tables with FK constraints, CASCADE deletes, indexes |
| 20241216000002 | Adds `content_hash` and `file_index` columns to `file_records` |
| 20241216000003 | Adds `scan_type` column to `scan_sessions` |

Core tables:
- `scan_sessions` — Scan metadata (drive letters, timestamps, status)
- `file_records` — Individual file metadata (path, size, hash, file_index)
- `folder_records` — Directory tree with computed sizes
- `recommendations` — Cleanup suggestions with risk levels
- `cleanup_operations` — Cleanup history
- `cleanup_items` — Per-file cleanup results
- `quarantine_records` — Restorable quarantined files
- `user_settings` — User preferences (singleton table)

## Safety Architecture

### Defense-in-Depth

| Layer | Implementation |
|-------|---------------|
| Path canonicalization | `Path::canonicalize()` before all destructive operations |
| Protected prefix allowlist | `C:\Windows`, `C:\Program Files`, `C:\Program Files (x86)`, `C:\ProgramData` + subdirectories |
| Protected bare filenames | Case-insensitive match for `pagefile.sys`, `hiberfil.sys`, `swapfile.sys` |
| Registry hive protection | `NTUSER.DAT*`, `UsrClass.dat*` at user profile paths |
| Reparse point detection | `symlink_metadata()` checks `FILE_ATTRIBUTE_REPARSE_POINT (0x400)` |
| Reparse blocking (pre/post canonicalize) | `validate_cleanup_path()` rejects symlinks/junctions before and after canonicalization |
| File-in-use detection | `OpenOptions::write()` test |
| TOCTOU protection | BLAKE3 content hash at scan + cleanup; file index + mtime verification |
| Default cleanup method | Recycle Bin via `SHFileOperationW` with `FOF_ALLOWUNDO` |

### Cleanup Methods

| Method | Implementation | Reversible | Default |
|--------|---------------|------------|---------|
| Recycle Bin | `SHFileOperationW` + `FOF_ALLOWUNDO` | Yes | Yes |
| Quarantine | Move to app-managed folder + DB manifest | Yes | No |
| Permanent | `fs::remove_file` / `remove_dir_all` | No | No |

## Platform Support

### Windows (Primary Target)
- Full Win32 API integration
- Drive detection via `GetLogicalDriveStringsW`
- Disk info via `GetDiskFreeSpaceExW`, `GetDriveTypeW`, `GetVolumeInformationW`
- Recycle Bin via `SHFileOperationW`
- Reparse point detection via `FILE_ATTRIBUTE_REPARSE_POINT`

### Linux (Development / Build)
- Drive letters are a Windows concept; Linux stub returns empty drive list
- Recycle Bin not supported (returns error)
- Reparse point detection returns false (Linux uses different symlink model)
- SQLite database and all other features work identically

## Security Properties

- **Zero network communication**: No HTTP client, no telemetry, no cloud sync
- **Local-first**: All data stored locally in SQLite
- **No auto-elevation**: Never requests administrator privileges
- **No automatic deletion**: User must explicitly select items and confirm
- **AI cannot authorize deletion**: Recommendations are advisory only
- **No data upload**: Zero data leaves the machine
