# SpacePilot Troubleshooting Guide

## Build Issues

### Rust Build Blocked by Code Integrity (Windows)

**Symptom:**
```
error: failed to run custom build command for `serde`
Caused by: could not execute process ...\build_script_build
Caused by: An Application Control policy has blocked this file. (os error 4551)
```

**Cause:** Windows Code Integrity / AppLocker / WDAC policy blocks execution of unsigned Cargo build scripts compiled at build time.

**Solutions:**
1. Build on a Windows machine without Code Integrity restrictions
2. Request IT administrator exception for Code Integrity Policy ID `{0283ac0f-fff1-49ae-ada1-8a933130cad6}` covering:
   - `%USERPROFILE%\.cargo\*`
   - `%TEMP%\cargo-install*`
   - Project `target\debug\build\*`
3. Use GitHub Actions CI/CD for Windows builds

**Note:** This does NOT affect WSL/Ubuntu builds. Code Integrity does not apply inside WSL.

### Missing Tauri CLI

**Symptom:**
```
error: no such command: `tauri`
```

**Solution:**
```bash
cargo install tauri-cli --version "^2"
```

### Missing Linux Build Dependencies

**Symptom:**
```
Package gtk+-3.0 was not found in the pkg-config search path
```

**Solution:**
```bash
sudo apt-get install -y libgtk-3-dev libwebkit2gtk-4.0-dev build-essential
```

### Frontend Build Fails

**Symptom:**
```
ERESOLVE unable to resolve dependency tree
```

**Solution:**
```bash
npm ci  # Use ci instead of install to respect package-lock.json
```
Do not use `--legacy-peer-deps` or `--force` as this may break dependency resolution.

### Missing icon.ico for Windows Installer

**Symptom:**
```
Error: Unable to find icon file: icons/icon.ico
```

**Cause:** `tauri.conf.json` references `icons/icon.ico` for NSIS/MSI installer icons, but only 1x1 pixel PNG placeholders exist in `src-tauri/icons/`.

**Solution:** Provide a valid `src-tauri/icons/icon.ico` (at least 32x32, preferably 256x256) before building Windows installers.

## Runtime Issues

### Application Fails to Launch (WSL2)

**Symptom:**
```
MESA-EGL: warning: failed to open /dev/dri/card0: Permission denied
TU: error: failed to open device /dev/dri/renderD128
```

**Cause:** WSL2 does not provide GPU passthrough for WebKitGTK through WSLg. The WebView cannot initialize a GL context.

**Workaround:** None available in WSL2. Test on a native Windows host for GUI verification.

**Note:** This does not affect code correctness. The Rust backend, Tauri framework, and database all initialize correctly. Only the GUI rendering is blocked.

### Drive Not Detected

**Cause:** Drive may not be mounted, accessible, or may be a network/removable drive excluded by default settings.

**Solution:**
1. Check drive is mounted and accessible
2. Verify Settings > Include removable drives / Include network drives
3. Use Refresh Drive button to re-enumerate

### Scan Slow on Large Drives

**Cause:** First scan performs full recursive traversal with BLAKE3 hashing.

**Solution:**
1. Use Quick scan mode (metadata only, no content hashing)
2. Exclude large directories in Settings > Excluded Paths
3. Subsequent scans can use incremental mode

### Files Not Moved to Recycle Bin

**Cause:** `SHFileOperationW` may fail due to quota limits, permissions, or path issues.

**Solution:**
1. Check Recycle Bin quota settings
2. Verify file is not in a protected directory
3. Check cleanup operation history for error details

### Database Not Initialized

**Symptom:**
```
Could not determine config directory
```

**Cause:** `directories::ProjectDirs` cannot determine the data directory.

**Solution:** Ensure `XDG_DATA_HOME` is set on Linux, or run on Windows where `%APPDATA%` is available.

## Database Issues

### Migration Failures

**Symptom:**
```
column already exists
```

**Cause:** Migrations already applied; re-running on existing database.

**Solution:** Migrations use `IF NOT EXISTS` and `ALTER TABLE ADD COLUMN IF NOT EXISTS` patterns. Delete the database file and restart if migration state is corrupted.

### Database Location

- Windows: `%APPDATA%\SpacePilot\spacepilot.db`
- Linux: `$XDG_DATA_HOME/com.spacepilot.SpacePilot/spacepilot.db`

### VACUUM and REINDEX

Both are safe, non-destructive operations exposed via Settings page:
- `VACUUM` — Reclaims database file space
- `REINDEX` — Rebuilds all indexes

## Security Issues

### Smart App Control Blocks Installer

**Cause:** Unsigned installer (no code signing certificate).

**Solution:** Obtain an Authenticode code-signing certificate and set `certificateThumbprint` in `tauri.conf.json`. Do not disable Smart App Control.

### Protected File Cleanup Attempted

**Behavior:** Cleanup is rejected by SafetyEngine. Protected paths include:
- `C:\Windows` and subdirectories
- `C:\Program Files`, `C:\Program Files (x86)`
- `C:\ProgramData`
- `pagefile.sys`, `hiberfil.sys`, `swapfile.sys` (any drive)
- `NTUSER.DAT*`, `UsrClass.dat*` (user profile)

This is expected behavior — protected files cannot become cleanup candidates.

## Getting Help

Check the following documentation:
- `BUILD.md` — Build instructions
- `ARCHITECTURE.md` — Technical deep-dive
- `SECURITY.md` — Security model
- `WINDOWS_COMPATIBILITY_AUDIT.md` — Windows compatibility status
- `TEST_REPORT.md` — Test results
- `FINAL_COMPLETION_REPORT.md` — Completion status
