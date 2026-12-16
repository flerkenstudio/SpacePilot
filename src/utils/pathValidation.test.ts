import { describe, it, expect } from 'vitest';
import { validateExcludedPath, validateExcludedPaths } from './pathValidation';

describe('validateExcludedPath', () => {
  describe('valid paths', () => {
    it('accepts empty path (placeholder)', () => {
      const result = validateExcludedPath('');
      expect(result.valid).toBe(true);
      expect(result.error).toBeNull();
    });

    it('accepts whitespace-only path', () => {
      const result = validateExcludedPath('   ');
      expect(result.valid).toBe(true);
    });

    it('accepts a rooted user path', () => {
      const result = validateExcludedPath('C:\\Users\\Test\\MyFolder');
      expect(result.valid).toBe(true);
    });

    it('accepts a rooted path with subdirectories', () => {
      const result = validateExcludedPath('D:\\Backups\\2024');
      expect(result.valid).toBe(true);
    });
  });

  describe('invalid paths - traversal', () => {
    it('rejects backslash traversal', () => {
      const result = validateExcludedPath('..\\..\\Windows\\System32');
      expect(result.valid).toBe(false);
      expect(result.error).toContain('traversal');
    });

    it('rejects forward slash traversal', () => {
      const result = validateExcludedPath('../../Windows/System32');
      expect(result.valid).toBe(false);
      expect(result.error).toContain('traversal');
    });

    it('rejects encoded traversal (treated as non-rooted path)', () => {
      const result = validateExcludedPath('%2e%2e\\Windows');
      expect(result.valid).toBe(false);
      expect(result.error).toContain('full path');
    });
  });

  describe('invalid paths - system directories', () => {
    it('rejects C:\\Windows', () => {
      const result = validateExcludedPath('C:\\Windows');
      expect(result.valid).toBe(false);
      expect(result.error).toContain('System paths');
    });

    it('rejects C:\\Windows\\System32', () => {
      const result = validateExcludedPath('C:\\Windows\\System32\\drivers');
      expect(result.valid).toBe(false);
      expect(result.error).toContain('System paths');
    });

    it('rejects C:\\Program Files', () => {
      const result = validateExcludedPath('C:\\Program Files\\App');
      expect(result.valid).toBe(false);
      expect(result.error).toContain('System paths');
    });

    it('rejects C:\\ProgramData', () => {
      const result = validateExcludedPath('C:\\ProgramData\\App');
      expect(result.valid).toBe(false);
      expect(result.error).toContain('System paths');
    });

    it('rejects $RECYCLE.BIN', () => {
      const result = validateExcludedPath('C:\\$RECYCLE.BIN');
      expect(result.valid).toBe(false);
      expect(result.error).toContain('System paths');
    });
  });

  describe('invalid paths - format', () => {
    it('rejects path with null byte', () => {
      const result = validateExcludedPath('C:\\Users\\Test\\file\0.txt');
      expect(result.valid).toBe(false);
    });

    it('rejects non-rooted relative path', () => {
      const result = validateExcludedPath('Users\\Test\\Folder');
      expect(result.valid).toBe(false);
      expect(result.error).toContain('full path');
    });

    it('rejects path with wildcard', () => {
      const result = validateExcludedPath('C:\\Users\\Test\\*');
      expect(result.valid).toBe(false);
    });
  });
});

describe('validateExcludedPaths', () => {
  it('returns valid for empty array', () => {
    const result = validateExcludedPaths([]);
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it('ignores empty strings', () => {
    const result = validateExcludedPaths(['', '   ', 'C:\\Users\\Test\\Folder']);
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it('collects errors for multiple invalid paths', () => {
    const result = validateExcludedPaths([
      'C:\\Windows\\System32',
      '..\\..\\etc',
      'C:\\Users\\Test\\Valid',
    ]);
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBe(2);
  });
});
