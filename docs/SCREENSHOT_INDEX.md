# SpacePilot Screenshot Index

## Screenshot Status

**No screenshots were captured** during this session due to WSL2 GPU limitations preventing the desktop application GUI from launching.

## Reason

The SpacePilot desktop application uses WebKitGTK (via Tauri/WebView2) for rendering. WSL2 on Windows 11 does not provide GPU passthrough for WebKitGTK through WSLg, resulting in:
- `failed to open /dev/dri/card0: Permission denied`
- `MESA-EGL: warning: failed to create dri2 screen`

This is an **environment limitation**, not a code defect. The application builds and initializes correctly but cannot render the WebView in WSL2.

## Required Screenshots (for future capture on Windows)

When the application is tested on a Windows host, the following screenshots should be captured:

| Screenshot | Description |
|------------|-------------|
| `docs/screenshots/dashboard.png` | Dashboard with storage overview and drive list |
| `docs/screenshots/drive-analysis.png` | Drive Analysis with category breakdown and folder tree |
| `docs/screenshots/smart-cleanup.png` | Smart Cleanup with recommendations and risk levels |
| `docs/screenshots/duplicate-finder.png` | Duplicate Finder with verified duplicate groups |
| `docs/screenshots/large-files.png` | Large Files with sortable file list |
| `docs/screenshots/scan-history.png` | Scan History with sessions and cleanup operations |
| `docs/screenshots/settings.png` | Settings with theme and cleanup options |
| `docs/screenshots/scan-progress.png` | Scan in progress with real-time progress |
| `docs/screenshots/scan-results.png` | Scan completion with statistics |
| `docs/screenshots/cleanup-confirmation.png` | Cleanup confirmation dialog |
| `docs/screenshots/cleanup-completion.png` | Cleanup completion with results |
| `docs/screenshots/empty-state.png` | Empty state (no scans yet) |

## How to Capture Screenshots

On a Windows host with the application running:

```powershell
# Launch SpacePilot
.\src-tauri\target\release\spacepilot.exe

# Use Windows Snipping Tool or PowerShell to capture each page
# Navigate through all 7 pages and capture screenshots
# Save to docs/screenshots/ directory
```

Then reference screenshots in README.md using relative paths:
```markdown
![Dashboard](docs/screenshots/dashboard.png)
```
