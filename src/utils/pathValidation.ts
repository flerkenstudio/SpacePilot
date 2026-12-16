// Path validation utilities for excluded paths input
// Prevents path traversal and protected system path injection

const SYSTEM_DRIVE_PREFIXES = [
  'c:\\windows',
  'c:\\program files',
  'c:\\program files (x86)',
  'c:\\programdata',
  'c:\\$recycle.bin',
  'c:\\system volume information',
];

const TRAVERSAL_PATTERNS = [new RegExp('(?:^|[\\\\/])\\.\\.(?:[\\\\/]|$)')];

const DANGEROUS_CHARS = [/\0/, /\*/, /\?/, /\|/, /</, />/];

export interface PathValidationResult {
  valid: boolean;
  error: string | null;
}

export function validateExcludedPath(path: string): PathValidationResult {
  const trimmed = path.trim();

  // Empty paths are allowed (placeholder) but not saved as exclusions
  if (trimmed.length === 0) {
    return { valid: true, error: null };
  }

  // Check for null bytes and dangerous wildcard characters
  for (const pattern of DANGEROUS_CHARS) {
    if (pattern.test(trimmed)) {
      return { valid: false, error: 'Path contains invalid characters' };
    }
  }

  // Check for path traversal sequences
  const lower = trimmed.toLowerCase();
  for (const pattern of TRAVERSAL_PATTERNS) {
    if (pattern.test(lower)) {
      return { valid: false, error: 'Path traversal is not allowed' };
    }
  }

  // Check if path is or is under a protected system directory
  const normalized = lower.replace(/\//g, '\\');
  for (const prefix of SYSTEM_DRIVE_PREFIXES) {
    if (normalized === prefix || normalized.startsWith(prefix + '\\')) {
      return { valid: false, error: 'System paths cannot be excluded' };
    }
  }

  // Must be a rooted path (drive letter or UNC)
  if (!/^[a-zA-Z]:\\/.test(trimmed) && !/^\\\\/.test(trimmed)) {
    return { valid: false, error: 'Enter a full path (e.g. C:\\Folder)' };
  }

  return { valid: true, error: null };
}

export function validateExcludedPaths(paths: string[]): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  let allValid = true;

  for (const path of paths) {
    const trimmed = path.trim();
    if (trimmed.length === 0) continue;
    const result = validateExcludedPath(path);
    if (!result.valid) {
      allValid = false;
      errors.push(result.error || 'Invalid path');
    }
  }

  return { valid: allValid, errors };
}
