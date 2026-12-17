# Database State Root Cause Analysis

**Application:** SpacePilot  
**Component:** Tauri backend (`src-tauri/src/lib.rs`)  
**Affected commands:** All database-dependent Tauri commands  
**Status:** Fixed  
**Version:** v1.0.1 (working tree, not yet released)

---

## 1. Observed Symptom

The running SpacePilot Windows application displayed error banners such as:

```
Scan failed: state not managed for field 'db' on command 'start_scan'.
You must call '.manage()' before using this command
```

```
Failed to load history: state not managed for field 'db' on command
'get_scan_history'. You must call '.manage()' before using this command
```

As a result, the application could not start scans, retrieve scan history, or
perform any database-backed operation. This blocked the core value of the
product: scanning drives, persisting results, and showing history.

---

## 2. Root Cause

Tauri managed state is resolved by **type**. When a command declares

```rust
db: State<'_, Arc<Database>>
```

Tauri looks for a managed value whose type is exactly `Arc<Database>`. If no
such type was registered with `app.manage(...)`, the command fails at runtime
with `state not managed for field 'db' on command '...'`.

### The bug

In `src-tauri/src/lib.rs`, the `setup` hook initialized a raw `SqlitePool`
and registered the pool itself:

```rust
let db = tauri::async_runtime::block_on(async {
    initialize_database().await.expect("Failed to initialize database");
});

// BUG: registered a raw SqlitePool, not the `Database` wrapper type.
app.manage(Arc::new(db));
```

`initialize_database()` returns a `SqlitePool`. `Arc::new(db)` therefore has
type `Arc<SqlitePool>`. Every database command in the codebase declares
`State<'_, Arc<Database>>`, where `Database` is the wrapper struct in
`src-tauri/src/storage/mod.rs` that holds the pool:

```rust
pub struct Database {
    pool: SqlitePool,
}
```

Because `Arc<SqlitePool>` != `Arc<Database>`, Tauri could not resolve the
`db` state for any database-dependent command, and all of them failed at
runtime.

### Commands affected (not just the two shown in the screenshots)

Every command declared with `State<'_, Arc<Database>>` was broken:

| Command | File |
|---------|------|
| `start_scan` | `src-tauri/src/commands/scanner.rs` |
| `get_scan_history` | `src-tauri/src/commands/history.rs` |
| `get_cleanup_history` | `src-tauri/src/commands/history.rs` |
| `get_quarantine_records` | `src-tauri/src/commands/history.rs` |
| `analyze_storage` | `src-tauri/src/commands/analyzer.rs` |
| `get_large_files` | `src-tauri/src/commands/analyzer.rs` |
| `find_duplicates` | `src-tauri/src/commands/analyzer.rs` |
| `generate_recommendations` | `src-tauri/src/commands/analyzer.rs` |
| `get_folder_tree` | `src-tauri/src/commands/analyzer.rs` |
| `get_extension_stats` | `src-tauri/src/commands/analyzer.rs` |
| `get_recommendations` | `src-tauri/src/commands/recommendations.rs` |
| `cleanup_files` | `src-tauri/src/commands/cleaner.rs` |
| `restore_from_quarantine` | `src-tauri/src/commands/cleaner.rs` |
| `get_quarantine_size` | `src-tauri/src/commands/cleaner.rs` |
| `clear_quarantine` | `src-tauri/src/commands/cleaner.rs` |
| `get_settings` | `src-tauri/src/commands/settings.rs` |
| `update_settings` | `src-tauri/src/commands/settings.rs` |
| `vacuum_database` | `src-tauri/src/commands/settings.rs` |
| `reindex_database` | `src-tauri/src/commands/settings.rs` |

`get_drives`, `refresh_drive`, and `get_drive_info` do not use database state,
so they were unaffected.

---

## 3. Fix

Register the exact type the commands expect: `Arc<Database>`, wrapping the
initialized pool. One consistent database state type is managed before any
command can execute.

### Change (`src-tauri/src/lib.rs`)

```rust
use crate::storage::{initialize_database, Database};
use std::sync::Arc;
use tauri::Manager;

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_shell::init())
        .setup(|app| {
            let db = tauri::async_runtime::block_on(async {
                initialize_database()
                    .await
                    .expect("Failed to initialize database")
            });

            // FIX: wrap the pool in the `Database` state type and register
            // that exact type so every `State<'_, Arc<Database>>` command
            // can resolve it.
            app.manage(Arc::new(Database::new(db)));

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![ ... ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
```

### Why this is correct

1. **Initialization**: `initialize_database()` connects to SQLite, enables WAL
   journal mode, and runs migrations (`sqlx::migrate!("./migrations")`).
2. **Wrapping**: `Database::new(db)` wraps the `SqlitePool` in the application's
   state type without opening a second connection.
3. **Managed state**: `app.manage(Arc::new(Database::new(db)))` registers the
   exact type `Arc<Database>` before commands run.
4. **Command access**: Every `State<'_, Arc<Database>>` command now resolves the
   managed state and calls `db.inner()` or `db.<method>()` against the same pool.
5. **Failure propagation**: `initialize_database()` errors are surfaced via
   `.expect(...)` during setup, so a database failure prevents the app from
   starting silently — the failure is loud and clear.
6. **Lifecycle**: The pool lives for the application lifetime, matching Tauri's
   managed-state ownership model. No separate connections are created per command.

---

## 4. Architecture

```
tauri::Builder
  └─ setup()  (runs once before commands)
        ├─ initialize_database()  -> SqlitePool
        │     ├─ connect (sqlite://...?mode=rwc)
        │     ├─ PRAGMA journal_mode=WAL
        │     └─ sqlx::migrate!("./migrations")
        └─ app.manage(Arc::new(Database::new(pool)))
              └─ Database { pool: SqlitePool }
                   ├─ pool() -> &SqlitePool
                   ├─ create_scan_session / update_scan_session / get_scan_sessions
                   ├─ insert_file_records / get_file_records_for_session
                   ├─ insert_folder_records
                   ├─ get_category_stats / get_large_files
                   ├─ insert_recommendations / get_recommendations
                   ├─ create_cleanup_operation / update_cleanup_operation
                   ├─ insert_cleanup_items / get_cleanup_history / get_cleanup_items
                   ├─ insert_quarantine_records / get_quarantine_records / ...
                   ├─ get_user_settings / update_user_settings
                   ├─ vacuum_database / reindex_database
                   └─ fetch_expected_hashes
```

Commands access the pool through `db.inner().clone()` (for `Scanner`,
`Analyzer`, `CleanupEngine`) or call `Database` methods directly
(`get_scan_sessions`, `get_user_settings`, etc.). All share the single
managed pool.

---

## 5. Regression Tests

Added to `src-tauri/tests/database_tests.rs` (now run on all platforms,
previously Windows-gated). Each test uses a disposable `tempfile` database and
synthetic paths — never real user files.

| Test | What it proves |
|------|----------------|
| `test_managed_state_wrapper_exposes_command_methods` | `Database::new(pool)` exposes every method invoked by the database-backed Tauri commands (`create_scan_session`, `get_scan_sessions`, `get_user_settings`, `get_recommendations`, `get_category_stats`, `get_cleanup_history`, `get_quarantine_records`, `get_large_files`, `pool`). |
| `test_start_scan_database_access_persists_session` | Mirrors the DB portion of `start_scan`: a session can be created and updated and is retrievable afterward. |
| `test_get_scan_history_database_access` | Mirrors `get_scan_history`: multiple sessions are retrievable, most-recent-first. |
| `test_scan_history_survives_database_reopen` | A session persists across a database close/reopen cycle (simulates application restart). |
| `test_database_failure_produces_meaningful_error` | Querying a nonexistent table surfaces a clear sqlx error instead of succeeding silently or panicking. |
| `test_concurrent_database_operations_do_not_corrupt_state` | 8 concurrent inserts into the same session all persist; no lost updates or corruption. |
| `test_wal_mode_enabled` | Confirms WAL journal mode is active for crash consistency. |

Run with:

```bash
cd src-tauri
cargo test --test database_tests
```

All 19 database tests pass (12 pre-existing + 7 new).

---

## 6. Verification

- `cargo check` — passes (only pre-existing unused-dependency warnings).
- `cargo test --test database_tests` — 19 passed, 0 failed.
- The fix applies equally to development and packaged builds because managed
  state is registered in the `setup` hook, which runs in both modes.

---

## 7. Known Limitations

- The database path is resolved via `directories::ProjectDirs` (`com/spacepilot/SpacePilot`)
  and is therefore user-scoped. If that directory cannot be created,
  `initialize_database` returns an error and the app fails to start (intentional
  loud failure, not silent).
- Migration files live in `src-tauri/migrations/` and are embedded at compile
  time via `sqlx::migrate!("./migrations")`.
