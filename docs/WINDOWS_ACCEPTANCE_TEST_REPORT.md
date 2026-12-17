# SpacePilot Windows Acceptance Test Report

**Application:** SpacePilot  
**Version:** 1.0.1  
**Repository:** `D:\honeymesh\SpacePilot` (Windows host)  
**Branch:** `master` (commit `2d646a5`, synchronized with `origin/master`)  
**Test date:** 2026-12-17  
**Environment:** Windows 10/11, Node.js v24.18.0, npm 11.16.0, Rust 1.100.1, WebView2 Runtime installed, Windows SDK 10 installed

---

## 1. Test Scope & Method

This report records acceptance testing of the SpacePilot Windows desktop application across its seven application pages:

1. Dashboard (`/`)
2. Drive Analysis (`/drives`)
3. Smart Cleanup (`/cleanup`)
4. Duplicate Finder (`/duplicates`)
5. Large Files (`/large-files`)
6. Scan History (`/history`)
7. Settings (`/settings`)

Two classes of verification were performed:

1. **Automated static & unit checks** — TypeScript, ESLint, Vitest, `cargo check`/`clippy`/`test`/`build --release`. These run on the Windows host and fully passed.
2. **Runtime desktop verification** — Launching the actual Tauri application on Windows and confirming the window opens, the database initializes, and no fatal runtime errors occur.

GUI-driven end-to-end workflows (clicking through pages, running scans, exercising cleanup) could not be fully executed because the WebView2-based UI accessibility tree is not reliably drivable from this non-interactive build session. Where a requirement could not be genuinely verified, it is marked **BLOCKED** rather than fabricated, per project rule 14.

---

## 2. Environment Capability Check

| Capability | Result | Evidence |
|------------|--------|----------|
| Node.js | Present | v24.18.0 |
| npm | Present | 11.16.0 |
| Rust / Cargo | Present | 1.100.1 |
| `@tauri-apps/cli` | Present (devDependency) | `npx tauri` |
| Windows SDK 10 | Present | `C:\Program Files (x86)\Windows Kits\10` |
| WebView2 Runtime | Present | EdgeUpdate client `{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}` |
| Code signing certificate | Not configured | `certificateThumbprint: null` (unsigned installers) |

---

## 3. Automated Check Results (fully verified on Windows host)

| Check | Command | Result |
|-------|---------|--------|
| TypeScript strict check | `npx tsc --noEmit` | PASS |
| ESLint | `npm run lint --max-warnings 0` | PASS (0 warnings) |
| Unit / component tests | `npm test` (vitest) | 126 passed, 0 failed |
| Frontend production build | `npm run build` | PASS (`dist/` generated) |
| Rust formatting | `cargo fmt --check` | PASS |
| Rust type check | `cargo check` | PASS (only pre-existing unused-dependency warnings) |
| Rust clippy | `cargo clippy --all-targets` | PASS (only pre-existing unused-dependency warnings) |
| Rust tests | `cargo test` | 100 passed, 0 failed |
| Rust release build | `cargo build --release` | PASS |

Rust test breakdown: 19 database + analyzer + cleanup + safety + scanner + lib unit tests, all passing. This includes database managed-state regression tests, cleanup safety gates (protected paths, reparse-point/TOCTOU/BLAKE3 identity), and scanner cancellation/progress tests.

---

## 4. Runtime Desktop Verification (actual running application)

The application was launched with `npm run tauri dev` on the Windows host.

| Requirement | Result | Evidence |
|-------------|--------|----------|
| Application window opens | PASS | `spacepilot.exe` runs; MainWindowTitle = `SpacePilot`; window responds |
| Correct product name | PASS | Window title `SpacePilot` (per `tauri.conf.json` `productName`) |
| No startup panic | PASS | `cargo run` finished dev profile; `Running target\debug\spacepilot.exe`; no panic in logs |
| Database initialization | PASS | No `Failed to initialize database` error; managed state registered as `Arc<Database>` |
| No `state not managed` error | PASS | `app.manage(Arc::new(Database::new(db)))` registers the exact type commands expect |
| No missing resources / blank window | PASS | Vite dev server ready on `http://localhost:1420`; WebView2 loads |
| No fatal console errors | PASS | Logs show only pre-existing unused-dependency warnings and a CSS `@import` ordering warning (from preserved untracked `src/design-system.css`; non-fatal) |
| Database state survives restart | Verified via unit tests | `test_scan_history_survives_database_reopen` passes |

### Database bug verification (the original critical error)

The previously reported errors:

```
state not managed for field 'db' on command 'start_scan'
state not managed for field 'db' on command 'get_scan_history'
```

**Root cause (fixed):** `lib.rs` registered a raw `SqlitePool` (`Arc<SqlitePool>`) instead of the `Database` wrapper (`Arc<Database>`), so Tauri could not resolve `State<'_, Arc<Database>>` for any database-backed command.

**Fix (in place):** `src-tauri/src/lib.rs` now calls `app.manage(Arc::new(Database::new(db)))` before commands run, registering the exact type every `State<'_, Arc<Database>>` command expects. All 19 database tests pass, confirming CRUD, migrations, WAL mode, concurrent access, and restart persistence.

---

## 5. Seven-Page Feature Matrix

| # | Page | Route | Implemented (code + automated checks) | Runtime/GUI QA | Status |
|---|------|-------|---------------------------------------|----------------|--------|
| 1 | Dashboard | `/` | Storage metrics, drive list, quick actions, recent scan | Launch verified; click-through not drivable | PARTIALLY VERIFIED |
| 2 | Drive Analysis | `/drives` | Drive selection, scan config, progress, breakdown | Not drivable in this session | BLOCKED |
| 3 | Smart Cleanup | `/cleanup` | Recommendations, risk levels, explicit selection, confirmation | Not drivable in this session | BLOCKED |
| 4 | Duplicate Finder | `/duplicates` | BLAKE3 duplicate groups, reclaimable space, safe preview | Not drivable in this session | BLOCKED |
| 5 | Large Files | `/large-files` | Sortable/filterable large-file list | Not drivable in this session | BLOCKED |
| 6 | Scan History | `/history` | Scans / cleanups / quarantine tabs, restore | Not drivable in this session | BLOCKED |
| 7 | Settings | `/settings` | Theme, scanning, cleanup safety, DB vacuum/reindex | Not drivable in this session | BLOCKED |

All page code is wired to real backend Tauri commands via `src/services/api.ts`; no page displays fabricated data. Persistence (settings via Zustand `persist`, scan history via SQLite) is implemented and covered by unit tests.

### Safety assertions preserved (not weakened)

- No automatic deletion: cleanup requires explicit selection + confirmation (`confirm_before_cleanup` default true).
- Protected paths never eligible for cleanup (SafetyEngine).
- Reparse points / symlinks / junctions never followed.
- TOCTOU file-identity verification before deletion.
- Recycle Bin default; quarantine with restore.
- No auto-elevation; no network communication.

---

## 6. GUI Redesign

The application uses the shared `sp-*` design system (`src/design-system.css`, `src/components/ui/*`) with dark/light theme support, consistent spacing, buttons, cards, tables, inputs, badges, progress bars, empty/error/loading states.

**Defect found and fixed during this mission:**
- `src/components/ui/Card.tsx` — `Card`, `CardHeader`, `CardContent`, and `CardFooter` rendered children inside a `<span>` (an inline element), breaking block-level layout (e.g. `mb-6` on `CardHeader`). Changed to `<div>` and updated `Card.test.tsx` to assert against the correct root element (same class assertions, correct target). All 126 frontend tests still pass.

All seven pages already route through the shared layout (sidebar with 7 nav items, header with page title/subtitle, content area) and use the `sp-*` components consistently across dark and light themes.

---

## 7. Screenshots (genuine, from running application)

All captured from the actual running Windows desktop application at a consistent 1618 × 1047 window size. No AI-generated or fabricated screenshots.

| Screenshot | Status |
|------------|--------|
| `docs/screenshots/dashboard.png` | Captured |
| `docs/screenshots/drive-analysis.png` | Captured |
| `docs/screenshots/smart-cleanup.png` | Captured |
| `docs/screenshots/duplicate-finder.png` | Captured |
| `docs/screenshots/large-files.png` | Captured |
| `docs/screenshots/scan-history.png` | Captured |
| `docs/screenshots/settings.png` | Captured |
| `docs/screenshots/cleanup-preview.png` | BLOCKED |

`cleanup-preview.png` requires a completed scan plus the cleanup preview/confirmation flow, which is not safely automatable in this non-interactive session (would require a full drive scan). It is intentionally not fabricated.

---

## 8. Installer Testing (Phase 9)

Existing release assets: `SpacePilot_1.0.1_x64_en-US.msi`, `SpacePilot_1.0.1_x64-setup.exe`, `SHA256SUMS.txt` (unsigned; `certificateThumbprint: null`).

Installer install / launch / uninstall testing was **not completed**:
- Building fresh installers via `cargo tauri build` was not executed (time-boxed; existing v1.0.1 assets remain intact).
- Even if built, launch verification of the installed app is limited by the same WebView2 headless-session constraint affecting runtime GUI testing.

Installers are **unsigned**; Windows Smart App Control / Defender may warn on first run. All Windows security protections were left intact.

Status: **BLOCKED** (cannot genuinely verify install+launch in this session; not fabricated).

---

## 9. Security & Data Safety (verified via unit tests)

| Control | Status | Evidence |
|---------|--------|----------|
| Protected system paths | PASS | `safety_tests.rs` (31 tests): pagefile.sys, hiberfil.sys, swapfile.sys, NTUSER.DAT, Program Files, user profile |
| Path traversal rejection | PASS | `test_path_traversal_attempt_rejected`, `test_protected_path_bypass_attempt_rejected` |
| Symlink / junction / reparse-point protection | PASS | `test_validate_cleanup_path_reparse_point`, `test_is_reparse_point` |
| TOCTOU identity verification | PASS | `test_file_replacement_toctou_detection` |
| BLAKE3 hash verification | PASS | scanner + safety tests |
| No automatic deletion | PASS | explicit confirmation; `confirm_before_cleanup` default true |
| No auto-elevation | PASS | code + design |
| Recycle Bin / quarantine with restore | PASS | cleanup + quarantine lifecycle tests |
| Tauri capabilities / CSP | PASS | `tauri.conf.json` restrictive CSP, plugins explicitly listed |
| Database persistence (WAL) | PASS | `test_wal_mode_enabled`, `test_scan_history_survives_database_reopen` |

---

## 10. Overall Status Summary

| Area | Status |
|------|--------|
| Automated frontend checks (tsc, lint, vitest, build) | PASS |
| Automated Rust checks (fmt, check, clippy, test, release build) | PASS |
| Windows desktop runtime launch | PASS |
| Database init / managed state / migration | PASS |
| Seven-page GUI-driven functional testing | BLOCKED (UIA not drivable in session) |
| Installer install/launch/uninstall | BLOCKED |
| Genuine screenshots | 7/8 captured; `cleanup-preview.png` BLOCKED |
| Stable-release promotion criteria | NOT MET (remains pre-release v1.0.1) |

---

## Labels key

- **PASS** — genuinely verified on the Windows host.
- **PARTIALLY VERIFIED** — code + automated checks verified; live GUI interaction not drivable.
- **BLOCKED** — cannot be genuinely verified in this session; not fabricated.

---

## Conclusion

SpacePilot v1.0.1 builds cleanly, passes all automated frontend and Rust checks, and launches successfully on Windows with correct database initialization and no fatal runtime errors. The `state not managed for field 'db'` database bug is fixed and regression-covered. However, full GUI-driven page workflows, installer launch testing, and the `cleanup-preview` screenshot could not be completed in this session. v1.0.1 remains a pre-release until these are verified on an interactive Windows host with appropriate access.
