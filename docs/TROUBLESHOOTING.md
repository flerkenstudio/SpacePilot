# SpacePilot Troubleshooting Guide

## Build Issues (Windows)

### `error: linker 'link.exe' not found`
**Cause:** Cargo was invoked from a standard shell without the MSVC C++ Build Tools environment initialized.

**Solution:** Run Cargo / `npx tauri build` from a **Developer PowerShell for VS** or call `vcvars64.bat` first:
```cmd
call "C:\Program Files (x86)\Microsoft Visual Studio\...\BuildTools\VC\Auxiliary\Build\vcvars64.bat"
```
Ensure the **Desktop development with C++** workload is installed.

### `'eslint' / 'vitest' / 'tsc' is not recognized` or Missing `@rollup/rollup-win32-x64-msvc`
**Cause:** `node_modules/` was installed in WSL/Linux and lacks Windows `.bin/*.cmd` shims and Windows Rollup native bindings.

**Solution:** Reinstall dependencies natively on Windows:
```powershell
npm ci
```

### Rust Build Blocked by Windows Code Integrity Policy
**Symptom:** `An Application Control policy has blocked this file. (os error 4551)` on `build_script_build.exe`.

**Cause:** Enterprise WDAC / AppLocker / Code Integrity policy blocks unsigned Cargo build scripts.

**Solutions:**
1. Build on a machine without Code Integrity restrictions, or
2. Request an administrator policy exception for `%USERPROFILE%\.cargo\*`, `%TEMP%\cargo-install*`, and `<repo>\src-tauri\target\debug\build\*`.

### Missing `WebView2` Runtime
```powershell
winget install Microsoft.WebView2Runtime
```

---

## Build Issues (Linux / WSL2)

### Missing GTK / WebKitGTK Libraries
```bash
sudo apt-get install -y libgtk-3-dev libwebkit2gtk-4.0-dev build-essential
```

### GUI Fails to Launch in WSL2 (`failed to open /dev/dri/card0`)
**Cause:** WSL2 does not provide GPU passthrough for WebKitGTK through WSLg. Run and test the desktop GUI natively on Windows.

---

## Runtime Issues

### Drive Not Detected
1. Verify the drive is mounted and accessible in Windows Explorer.
2. Check **Settings > Scan Behavior** if scanning removable or network drives.
3. Click **Refresh** on the Dashboard.

### Scan Slow on Large Drives
1. Use **Quick** scan mode (metadata only, skips BLAKE3 content hashing).
2. Add large/irrelevant directories to **Settings > Excluded Paths**.
3. Use **Incremental** scan mode for follow-up scans.

### Protected File Cleanup Rejected
Cleanup is intentionally blocked by `SafetyEngine` for protected paths (`C:\Windows`, `C:\Program Files`, `C:\Program Files (x86)`, `C:\ProgramData`, `pagefile.sys`, `hiberfil.sys`, `swapfile.sys`, `NTUSER.DAT*`, `UsrClass.dat*`), reparse points/symlinks/junctions, and user-excluded paths.

### Smart App Control Blocks Unsigned Installer
If the installer is unsigned (`certificateThumbprint: null`), Windows Smart App Control may block execution. Sign the installer with a valid Authenticode certificate before distribution—do not disable Smart App Control.

---

## Database Issues

### Database Location
- **Windows**: `%APPDATA%\SpacePilot\spacepilot.db`
- **Linux**: `$XDG_DATA_HOME/spacepilot/spacepilot.db`

### Resetting a Corrupted Database
Close SpacePilot, remove or rename `spacepilot.db` (and `-wal` / `-shm` files), and relaunch to re-run SQLx migrations cleanly.

### Maintenance
Use **VACUUM** and **REINDEX** in **Settings > Storage** to reclaim space and rebuild SQLite indexes.
