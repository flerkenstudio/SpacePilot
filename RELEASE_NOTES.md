# SpacePilot v1.0.0 Release Notes

**Release Date**: TBD (pending Windows Code Integrity policy exception)  
**Codename**: "First Flight"  
**Status**: Pre-release — Build blocked by Windows Code Integrity policy (confirmed on 3 machines)

---

## 🎯 Overview

SpacePilot v1.0.0 is the initial release of a privacy-first, offline Windows desktop application for intelligent storage analysis and safe cleanup. Built with Tauri 2, React 18, TypeScript, and Rust.

---

## ✨ New Features

### Core Functionality
- **Drive Detection** — Detects all local fixed drives with capacity, usage, filesystem type, and system drive identification
- **Filesystem Scanning** — Parallel, recursive directory traversal with real-time progress reporting and cancellation support
- **Storage Analysis** — Categorizes files into 10 types (images, videos, audio, documents, archives, applications, development, temporary, system, other) with size distribution
- **Large File Detection** — Configurable thresholds (100MB, 500MB, 1GB, 5GB+) with sortable, filterable results
- **Duplicate Finder** — 3-stage verified detection: size grouping → partial BLAKE3 (64KB) → full BLAKE3 streaming hash
- **Smart Recommendations** — 11 rule-based detection categories with risk classification (Green/Yellow/Red) and reclaimable space estimates
- **Safe Cleanup** — Windows Recycle Bin (default), Quarantine with restore, or Permanent deletion with confirmations
- **Scan History** — Persistent record of all scans, cleanup operations, and quarantined files — **Restore functionality fully implemented**

### Safety & Privacy
- **Zero Network Communication** — Fully offline operation, no telemetry, no accounts
- **Protected Paths** — Windows system directories, Program Files, user registry hives automatically excluded; pagefile.sys/hiberfil.sys/swapfile.sys protected at any drive root
- **Reparse Point Protection** — Symbolic links, junctions, mount points detected and never followed
- **TOCTOU Protection** — File identity verified (inode + modified time + BLAKE3 content hash) immediately before deletion
- **File Identity Verification** — Re-checked immediately before every cleanup operation
- **Recycle Bin Default** — Safe deletion via Windows Shell API (`SHFileOperation` with `FOF_ALLOWUNDO`)
- **Quarantine Fallback** — App-managed quarantine with manifest and restore capability
- **No Auto-Elevation** — Never requests administrator privileges

### User Experience
- **Dark/Light/System Theme** — Persisted with OS sync
- **Responsive Layout** — Collapsible sidebar, works on various screen sizes
- **Real-time Progress** — Live scan updates with file count, current path, estimated time
- **Accessible UI** — ARIA labels, keyboard navigation, semantic HTML
- **Virtualized Lists** — LargeFiles and DuplicateFinder pages use virtual scrolling for smooth rendering of large datasets
- **Detailed Explanations** — Every recommendation shows why it was flagged and risk level

### Scanning Modes
- **Full Scan** — Complete filesystem traversal with BLAKE3 content hashing
- **Quick Scan** — Metadata-only scan (size, timestamps) without content hashing — fast
- **Incremental Scan** — Compares against previous scan; detects new, modified, deleted, and renamed files; skips unchanged files

---

## 📋 Seven Application Pages

| Page | Description |
|------|-------------|
| **Dashboard** | Storage overview, drive list with usage bars, quick scan actions |
| **Drive Analysis** | Category breakdown, interactive folder tree, extension stats, large files |
| **Smart Cleanup** | Risk-filtered recommendations with selection, bulk cleanup, confirmations |
| **Duplicate Finder** | Verified duplicate groups with file comparison, "Select Duplicates" helper |
| **Large Files** | Sortable/filterable list with thresholds, search, type filtering |
| **Scan History** | Past scans, cleanup operations, quarantine records with expandable details — **Restore fully implemented** |
| **Settings** | Theme, scan behavior, cleanup options, excluded paths, privacy info |

---

## 🔒 Security Model

### Threat Mitigations

| Threat | Mitigation |
|--------|------------|
| Path traversal | Canonicalization + prefix checking against protected allowlist |
| Reparse point attacks | `FILE_ATTRIBUTE_REPARSE_POINT` detection; never followed |
| TOCTOU file replacement | File identity verified (inode + mtime + BLAKE3 content hash) immediately before deletion |
| Protected path bypass | Centralized safety engine; all cleanup passes through `validate_cleanup_path()` |
| Malicious cleanup | Safety engine allowlist; only Green/Yellow eligible items cleanable |
| Accidental deletion | Recycle Bin default; confirmation dialogs with exact targets |
| Data exfiltration | Zero network code; no telemetry; local SQLite only |

### Protected Paths (Never Cleaned)

- `C:\Windows` and all subdirectories
- `C:\Program Files` and `C:\Program Files (x86)`
- `C:\ProgramData`
- User registry hives: `NTUSER.DAT*`, `UsrClass.dat*`
- System boot/recovery directories

---

## 🛠 Technical Specifications

### Architecture
- **Frontend**: React 18 + TypeScript + Vite + Tailwind CSS + Zustand + React Router 6
- **Backend**: Rust + Tauri 2 + Tokio + Rayon + WalkDir + BLAKE3 + SQLx (SQLite)
- **Database**: SQLite with WAL mode, versioned migrations, FK constraints
- **Desktop**: WebView2 (Windows 10/11), native OS integration

### Performance
- **Scanning**: Parallel hashing with Rayon; single-threaded WalkDir for filesystem safety
- **Database**: Batched inserts (1000 records/transaction); proper indexes
- **Hashing**: BLAKE3 streaming for full-file hashes; 64KB partial hashes for candidates
- **Memory**: Batched processing; no full file content loading

### System Requirements
- **OS**: Windows 10 (1903+) or Windows 11, x64
- **RAM**: 4 GB minimum (8 GB recommended for large drives)
- **Disk**: 100 MB for application + database
- **Runtime**: WebView2 (included in Windows 10/11)

---

## 📦 Installation

### End Users (When Available)

1. Download `SpacePilot_1.0.0_x64-setup.exe` or `.msi`
2. Run installer (per-user or system-wide)
3. Launch from Start Menu or Desktop shortcut

### Developers

```powershell
# Prerequisites
winget install Rustlang.Rustup
rustup default stable

# Build
git clone https://github.com/flerkenstudio/SpacePilot.git
cd SpacePilot
npm install
npm run build
cd src-tauri
cargo build --release
cargo tauri build  # Creates MSI + NSIS installers
```

---

## 🐛 Known Issues & Limitations

| Issue | Impact | Workaround / Status |
|-------|--------|---------------------|
| **Windows Code Integrity blocks build** | Cannot build installer on corporate machines | Administrator exception required for Code Integrity Policy ID `{0283ac0f-fff1-49ae-ada1-8a933130cad6}`, or use clean machine (confirmed blocked on 3 machines) |
| **No incremental scanning runtime verification** | Feature implemented but not tested at runtime | Test on machine without AppLocker |
| **No list virtualization runtime verification** | Feature implemented but not tested with very large datasets | Test with 10k+ items |
| **No database encryption** | SQLite DB at %APPDATA% not encrypted | Consider SQLCipher for sensitive environments |
| **No E2E tests** | No automated end-to-end testing | Manual testing only |
| **No runtime security testing** | Integration/security tests written but cannot execute | Run on machine without Code Integrity restrictions |

---

## 🗺 Roadmap (v1.1+)

| Feature | Target |
|---------|--------|
| Runtime verification of incremental scanning | v1.1 (requires unblocked build machine) |
| Scheduled scans via Task Scheduler | v1.1 |
| File preview in Duplicate Finder | v1.1 |
| Custom cleanup rules (regex/path patterns) | v1.1 |
| Export reports (HTML/CSV) | v1.1 |
| Shell extension (right-click analyze) | v1.2 |
| macOS/Linux support | v1.2 |
| Plugin API for custom rules | v1.2 |
| Full WCAG 2.1 AA compliance | v1.2 |
| SQLCipher encrypted database | v1.2 |

---

## 📄 License

Proprietary — SpacePilot Team

---

## 🙏 Acknowledgments

- **Tauri** — Secure, lightweight desktop framework
- **WalkDir** — Safe filesystem traversal
- **Rayon** — Parallel processing
- **BLAKE3** — Fast cryptographic hashing
- **SQLx** — Compile-time checked SQL
- **Tailwind CSS** — Utility-first styling
- **Zustand** — Simple state management
- **Lucide** — Beautiful icons

---

## 📞 Support

- **Issues**: GitHub Issues (when repository is public)
- **Documentation**: See `BUILD.md`, `ARCHITECTURE.md`, `SECURITY.md`
- **Security**: Report vulnerabilities privately via GitHub Security Advisories

---

**SpacePilot v1.0.0** — Understand your storage. Clean safely. Stay private.
