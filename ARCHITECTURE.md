# SpacePilot Technical Architecture

## System Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                        SpacePilot App                           │
├─────────────────────────────────────────────────────────────────┤
│  Frontend (React/TypeScript)         │  Backend (Rust/Tauri)   │
│  ┌─────────────────────────────────┐  │  ┌───────────────────┐  │
│  │ Pages                           │  │  │ Tauri Commands    │  │
│  │ • Dashboard                     │  │  │ • drives          │  │
│  │ • DriveAnalysis                 │  │  │ • scanner         │  │
│  │ • SmartCleanup                  │  │  │ • analyzer        │  │
│  │ • DuplicateFinder               │  │  │ • recommendations │  │
│  │ • LargeFiles                    │  │  │ • cleaner         │  │
│  │ • ScanHistory                   │  │  │ • history         │  │
│  │ • Settings                      │  │  │ • settings        │  │
│  ├─────────────────────────────────┤  │  ├───────────────────┤  │
│  │ State (Zustand)                 │  │  │ Core Modules      │  │
│  │ • Drives, Sessions, Files       │  │  │ • Scanner         │  │
│  │ • Recommendations, Selection    │  │  │ • Analyzer        │  │
│  │ • History, Settings             │  │  │ • Safety Engine   │  │
│  ├─────────────────────────────────┤  │  │ • Cleanup Engine  │  │
│  │ Services (API)                  │  │  │ • Storage (SQLx)  │  │
│  │ • Tauri invoke wrappers         │  │  └───────────────────┘  │
│  └─────────────────────────────────┘  └─────────────────────────┘
└─────────────────────────────────────────────────────────────────┘
```

## Data Flow

### Scan Operation
```
User clicks "Scan" 
    → Frontend: start_scan(driveLetters)
    → Backend: Scanner::scan_drives()
    → WalkDir traversal (parallel with Rayon)
    → FileRecord/FolderRecord batches → SQLite
    → Progress events → Frontend UI
    → Analyzer: category stats, large files, duplicates
    → Recommendations generated
    → Frontend: displays results
```

### Cleanup Operation
```
User selects files → "Clean"
    → Frontend: cleanup_files(paths, method)
    → Backend: CleanupEngine::cleanup_files()
    → SafetyEngine::validate_cleanup_path() for each
    → SHFileOperation (Recycle Bin) OR Quarantine move
    → Results recorded in cleanup_operations, cleanup_items
    → Quarantine records if applicable
    → Frontend: shows results
```

## Module Details

### 1. Scanner (`src-tauri/src/scanner/`)

**Drive Detection** (`drive.rs`)
- `GetLogicalDriveStringsW` → drive letters
- `GetDiskFreeSpaceExW` → space info
- `GetDriveTypeW` → classification
- `GetVolumeInformationW` → label, filesystem

**Filesystem Traversal** (`mod.rs`)
- `WalkDir` with `follow_links(false)`, `same_file_system(true)`
- Filters: `$RECYCLE.BIN`, `System Volume Information`, hidden files
- Metadata: size, timestamps, extension → category
- Bounded batches (1000 files) for progress
- Cancellation via channel

**Progress Tracking** (`progress.rs`)
- Periodic updates (500ms) via tokio interval
- Stage: Initializing → Scanning → Analyzing → Completed

### 2. Analyzer (`src-tauri/src/analyzer/`)

**Storage Analysis** (`storage.rs`)
- SQL aggregation: category stats, extension stats
- Folder tree reconstruction from parent_path
- Large file queries with thresholds

**Duplicate Detection** (`duplicates.rs`)
```
Stage 1: Group by size (SQL ORDER BY size)
Stage 2: Partial BLAKE3 hash (64KB) for groups > 1
Stage 3: Full BLAKE3 hash for collision groups
Result: Verified duplicate groups with reclaimable space
```
- Rayon parallel hashing
- Memory-efficient streaming

**Recommendations** (`recommendations.rs`)
- Rule-based detection per category
- Each rule: detection criteria, risk level, reason
- Safety filter applied post-generation

### 3. Safety Engine (`src-tauri/src/safety/mod.rs`)

**Protected Paths** (allowlist approach):
```rust
protected_prefixes = [
    C:\Windows, C:\Program Files, C:\Program Files (x86),
    C:\ProgramData, C:\Users\<user>, C:\Users\<user>\AppData
]
protected_files = [pagefile.sys, hiberfil.sys, NTUSER.DAT, ...]
```

**Validation Pipeline**:
1. Canonicalize path
2. Check protected prefixes
3. Check protected files
4. Check reparse point (FILE_ATTRIBUTE_REPARSE_POINT)
5. Check file-in-use (write access test)

### 4. Cleanup Engine (`src-tauri/src/cleanup.rs`)

**Methods**:
- `RecycleBin`: `SHFileOperationW` with `FOF_ALLOWUNDO | FOF_NOCONFIRMATION`
- `Quarantine`: Move to `%APPDATA%\SpacePilot\quarantine\` with manifest
- `Permanent`: `fs::remove_file` / `remove_dir_all` (explicit only)

**Quarantine Features**:
- Preserves directory structure
- Timestamped filenames to avoid collisions
- Manifest in database for restore
- Size limits with auto-cleanup

### 5. Storage Layer (`src-tauri/src/storage/`)

**Database**: SQLite via SQLx
- Migrations in `src-tauri/migrations/`
- Connection pool with WAL mode
- Prepared statements for all queries

**Tables**:
```sql
scan_sessions        -- Scan metadata
file_records         -- Individual files
folder_records       -- Directory tree with sizes
recommendations      -- Cleanup suggestions
cleanup_operations   -- Cleanup history
cleanup_items        -- Per-file cleanup results
quarantine_records   -- Restorable files
user_settings        -- Preferences (singleton)
```

## Frontend Architecture

### State Management (Zustand)
```typescript
interface AppState {
  // Data
  drives: Drive[];
  currentSession: ScanSession | null;
  categoryStats: CategoryStats[];
  largeFiles: LargeFile[];
  duplicateGroups: DuplicateGroup[];
  recommendations: Recommendation[];
  cleanupHistory: CleanupOperation[];
  
  // UI State
  selectedDrives: string[];
  scanProgress: ScanProgress | null;
  selectedRecommendations: Set<number>;
  isScanning: boolean;
  
  // Persisted
  settings: UserSettings;
}
```

### Pages & Routes
| Route | Component | Purpose |
|-------|-----------|---------|
| `/` | Dashboard | Overview, drive list, quick scan |
| `/drives` | DriveAnalysis | Deep dive per drive |
| `/cleanup` | SmartCleanup | Recommendations with risk levels |
| `/duplicates` | DuplicateFinder | Duplicate groups, file comparison |
| `/large-files` | LargeFiles | Sortable/filterable large files |
| `/history` | ScanHistory | Past scans, cleanups, quarantine |
| `/settings` | Settings | Theme, scan, cleanup, privacy |

### Component Library
- **Button** - Primary, secondary, danger, ghost variants
- **Card** - Header, title, description, content, footer
- **Badge** - Risk levels (green/yellow/red/blue/gray)
- **Input/Textarea** - Label, error, hint support
- **Select** - Native select with custom styling
- **Progress** - Animated, labeled, variant support
- **Toaster** - Toast notifications with auto-dismiss

## Performance Considerations

### Scanning
- **Parallelism**: Rayon thread pool (CPU cores)
- **Batching**: 1000 files per DB insert
- **Memory**: Streaming hashes, no full file loads
- **Cancellation**: Cooperative, checked per directory

### Database
- **Indexes**: On scan_session_id, category, size, drive_letter
- **WAL Mode**: Concurrent reads during writes
- **Transactions**: Batch inserts in single transaction

### UI
- **Virtualization**: Not yet implemented (TODO for large lists)
- **Memoization**: React.memo on list items
- **Debouncing**: Search/filter inputs

## Error Handling

### Rust
- `anyhow::Result` for errors with context
- `thiserror` for typed errors
- Graceful degradation (skip inaccessible, continue scan)

### TypeScript
- Try/catch on all API calls
- User-friendly error toasts
- Loading states for async operations

## Testing Strategy

### Unit Tests (Rust)
```rust
#[cfg(test)]
mod tests {
    #[test] fn test_safety_engine_creation() {}
    #[test] fn test_is_protected_windows() {}
    #[test] fn test_is_cleanup_allowed() {}
}
```

### Integration Tests
- Temp directories with synthetic files
- Test fixtures: empty, nested, locked, duplicates
- Never test on real user/system directories

## Deployment

### Build Pipeline
1. `npm run build` → `dist/`
2. `cargo build --release` → `target/release/spacepilot.exe`
3. `cargo tauri build` → MSI + NSIS installers

### Installer Features
- Per-user or system install
- Desktop/Start Menu shortcuts
- Auto-update not implemented (manual updates)
- WebView2 bootstrapper download

## Extensibility Points

1. **Custom Cleanup Rules** - Add to `recommendations.rs`
2. **File Categories** - Extend `FileCategory` enum
3. **Scanner Filters** - Modify `should_skip_entry`
4. **UI Themes** - Extend Tailwind config
5. **Database Schema** - Add migrations

## Future Architecture Changes

### Incremental Scanning
- Store file hashes/timestamps
- Compare on re-scan
- Only process changed files

### Plugin System
- Dynamic library loading
- Custom recommendation rules
- Custom cleanup actions

### Cross-Platform
- Abstract `DriveDetector`, `FileScanner` traits
- Platform-specific implementations
- Conditional compilation

## Dependencies

### Rust (Cargo.toml)
| Crate | Purpose |
|-------|---------|
| tauri | Desktop framework |
| sqlx | Async SQLite |
| walkdir | Filesystem traversal |
| rayon | Parallel processing |
| blake3 | Cryptographic hashing |
| windows | Win32 API bindings |
| chrono | Date/time handling |
| uuid | Unique identifiers |

### TypeScript (package.json)
| Package | Purpose |
|---------|---------|
| react | UI framework |
| zustand | State management |
| react-router-dom | Routing |
| @tanstack/react-query | Server state (unused currently) |
| recharts | Charts |
| lucide-react | Icons |
| tailwindcss | Styling |