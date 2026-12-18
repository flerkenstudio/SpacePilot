import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { invoke } from '@tauri-apps/api/core';
import Dashboard from '@/pages/Dashboard';
import Layout from '@/layouts/Layout';
import { useStore } from '@/store';

const errors: string[] = [];
const origError = console.error;
beforeEach(() => {
  errors.length = 0;
  console.error = (...args: unknown[]) => { errors.push(args.join(' ')); };
  window.localStorage.clear();
  vi.mocked(invoke).mockResolvedValue(null);
  useStore.setState({
    drives: [],
    selected_drives: [],
    scan_progress: null,
    current_session: null,
    category_stats: [],
    large_files: [],
    duplicate_groups: [],
    recommendations: [],
    selected_recommendations: new Set(),
    cleanup_history: [],
    settings: {
      theme: 'dark',
      scan_hidden_files: false,
      scan_system_files: false,
      excluded_paths: [],
      large_file_thresholds: [100 * 1024 * 1024, 500 * 1024 * 1024, 1024 * 1024 * 1024, 5 * 1024 * 1024 * 1024],
      include_removable_drives: false,
      include_network_drives: false,
      auto_refresh_drives: true,
      quarantine_location: '',
      max_quarantine_size: 10 * 1024 * 1024 * 1024,
      confirm_before_cleanup: true,
      show_protected_files: false,
    },
    is_scanning: false,
    last_error: null,
  });
});
afterEach(() => {
  console.error = origError;
  vi.restoreAllMocks();
});

describe('Dashboard resilience (no white screen on bad backend data)', () => {
  it('does not crash when getDrives returns null and surfaces an error instead', async () => {
    vi.mocked(invoke).mockResolvedValue(null);
    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<Dashboard />} />
          </Route>
        </Routes>
      </MemoryRouter>
    );
    await waitFor(() => {
      expect(screen.getByText(/Failed to load drives: unexpected response from backend/)).toBeInTheDocument();
    });
    expect(errors.some((e) => e.includes('reduce'))).toBe(false);
  });

  it('renders empty state when getDrives returns an empty array', async () => {
    vi.mocked(invoke).mockResolvedValue([]);
    render(
      <MemoryRouter initialEntries={['/']}>
        <Dashboard />
      </MemoryRouter>
    );
    await waitFor(() => {
      expect(screen.getByText('No drives detected')).toBeInTheDocument();
    });
  });
});
