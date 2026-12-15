# SpacePilot Security Architecture

## Threat Model

### Assets to Protect
- User files and directories
- System integrity (Windows installation)
- User privacy (no data exfiltration)
- Application integrity

### Threat Actors
- Malicious software attempting to trick cleanup
- User error (accidental deletion)
- Application bugs
- Supply chain attacks

## Security Controls

### 1. Path Validation (`src-tauri/src/safety/mod.rs`)

```rust
pub fn validate_cleanup_path(&self, path: &str) -> Result<PathBuf> {
    let path = Path::new(path);
    let canonical = path.canonicalize()?;
    
    // Block protected paths
    if self.is_protected(&canonical.to_string_lossy()) {
        return Err(anyhow::anyhow!("Path is protected"));
    }
    
    // Block reparse points
    if self.is_reparse_point(&canonical) {
        return Err(anyhow::anyhow!("Path is a reparse point"));
    }
    
    Ok(canonical)
}
```

**Protected Directories:**
- `C:\Windows` and all subdirectories
- `C:\Program Files` and `C:\Program Files (x86)`
- `C:\ProgramData`
- User profile directories (`NTUSER.DAT`, `AppData`)
- System boot/recovery directories

### 2. Reparse Point Handling

- Symbolic links, junctions, mount points detected via `FILE_ATTRIBUTE_REPARSE_POINT`
- Never followed during scanning or cleanup
- Prevents directory traversal attacks

### 3. File Identity Verification

Before every cleanup operation:
1. Path canonicalized
2. Protected path check
3. Reparse point check
4. File-in-use check (write access test)
5. Only then proceed with deletion

### 4. Cleanup Methods (Priority Order)

1. **Recycle Bin** (Default) - `SHFileOperation` with `FOF_ALLOWUNDO`
2. **Quarantine** - Move to app-managed folder with manifest
3. **Permanent** - Only with explicit user consent, never default

### 5. Database Security

- SQLite with WAL mode for crash consistency
- No encryption currently (consider SQLCipher for sensitive environments)
- Local-only, no network access

### 6. Privacy Guarantees

- **Zero Network Communication**: No HTTP client in backend
- **No Telemetry**: No analytics, crash reporting, or usage tracking
- **No Accounts**: No authentication, no cloud sync
- **Local-First**: All data stays on device

## Attack Surface Analysis

| Component | Risk | Mitigation |
|-----------|------|------------|
| Filesystem Scanner | Medium | Read-only, no symlinks, error handling |
| Tauri Commands | Medium | Input validation, capability restrictions |
| Database | Low | Local SQLite, parameterized queries |
| Cleanup Engine | High | Safety engine gatekeeper, Recycle Bin default |
| IPC (Frontend↔Backend) | Low | Tauri's secure IPC, no eval |

## Secure Coding Practices

### Rust Backend
- `#[forbid(unsafe_code)]` in production builds
- All external inputs validated
- `anyhow` for error context, no panic in production
- `tracing` for audit logging

### TypeScript Frontend
- Strict TypeScript config
- No `dangerouslySetInnerHTML`
- CSP-compatible (no inline scripts)
- Sanitized user inputs

## Capability Permissions (Tauri)

```json
{
  "permissions": [
    "core:default",
    "dialog:allow-open",
    "dialog:allow-save",
    "fs:allow-read-file",
    "fs:allow-read-dir",
    "fs:allow-exists",
    "fs:allow-metadata",
    "opener:default",
    "shell:allow-open"
  ]
}
```

**Principle of Least Privilege**: Only required permissions granted.

## Vulnerability Management

### Dependencies
- `cargo audit` for Rust dependencies
- `npm audit` for Node dependencies
- Regular updates via Dependabot

### Build Integrity
- `Cargo.lock` committed
- `package-lock.json` committed
- Reproducible builds

## Incident Response

### If Malicious Cleanup Detected
1. User can restore from Recycle Bin
2. Quarantine files restorable via app
3. Database tracks all operations for audit

### If Application Compromised
- No network = no data exfiltration
- No auto-update mechanism = supply chain protection
- User can uninstall cleanly

## Compliance

- **GDPR**: No personal data collected
- **CCPA**: No data sale, no tracking
- **SOC 2**: Local-first architecture aligns with confidentiality

## Future Security Enhancements

1. **SQLCipher** - Encrypted database at rest
2. **Code Signing** - Authenticode signatures for binaries
3. **Reproducible Builds** - Verifiable build artifacts
4. **SBOM Generation** - Software Bill of Materials
5. **Fuzzing** - AFL/ honggfuzz for parser components