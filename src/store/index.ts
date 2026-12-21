import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { 
  Drive, 
  ScanProgress, 
  ScanSession, 
  CategoryStats, 
  LargeFile, 
  DuplicateGroup, 
  Recommendation, 
  CleanupOperation, 
  UserSettings,
  ScanActivityPoint,
  ScanPathEntry,
  AppState 
} from '@/types';

const MAX_ACTIVITY_POINTS = 60;
const MAX_RECENT_PATHS = 5;

interface StoreActions {
  setDrives: (drives: Drive[]) => void;
  setSelectedDrives: (drives: string[]) => void;
  toggleDrive: (letter: string) => void;
  setScanProgress: (progress: ScanProgress | null) => void;
  pushScanProgressSample: (progress: ScanProgress) => void;
  setCurrentSession: (session: ScanSession | null) => void;
  setCategoryStats: (stats: CategoryStats[]) => void;
  setLargeFiles: (files: LargeFile[]) => void;
  setDuplicateGroups: (groups: DuplicateGroup[]) => void;
  setRecommendations: (recs: Recommendation[]) => void;
  setSelectedRecommendations: (ids: Set<number>) => void;
  toggleRecommendation: (id: number) => void;
  selectAllRecommendations: (riskLevel?: 'green' | 'yellow') => void;
  clearRecommendationSelection: () => void;
  setCleanupHistory: (history: CleanupOperation[]) => void;
  addCleanupOperation: (op: CleanupOperation) => void;
  updateCleanupOperation: (id: number, updates: Partial<CleanupOperation>) => void;
  setSettings: (settings: Partial<UserSettings>) => void;
  setReducedMotion: (reduced: boolean) => void;
  setIsScanning: (scanning: boolean) => void;
  setLastError: (error: string | null) => void;
  resetScanData: () => void;
}

const defaultSettings: UserSettings = {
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
};

const initialState: AppState = {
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
  settings: defaultSettings,
  is_scanning: false,
  last_error: null,
  scan_activity: [],
  recent_scan_paths: [],
  reduced_motion: false,
};

export const useStore = create<AppState & StoreActions>()(
  persist(
    (set) => ({
      ...initialState,
      
      setDrives: (drives) => set({ drives: Array.isArray(drives) ? drives : [] }),
      
      setSelectedDrives: (selected_drives) => set({ selected_drives }),
      
      toggleDrive: (letter) => set((state) => ({
        selected_drives: state.selected_drives.includes(letter)
          ? state.selected_drives.filter((d) => d !== letter)
          : [...state.selected_drives, letter],
      })),
      
      setScanProgress: (scan_progress) => set({ scan_progress }),

      pushScanProgressSample: (progress) =>
        set((state) => {
          const ts = progress.timestamp_ms ?? Date.now();
          let nextActivity = state.scan_activity;
          if (progress.stage === 'initializing' && progress.files_scanned === 0) {
            nextActivity = [];
          } else {
            const point: ScanActivityPoint = {
              timestamp_ms: ts,
              files_scanned: progress.files_scanned,
              directories_scanned: progress.directories_scanned,
              total_size: progress.total_size,
              files_per_second:
                typeof progress.files_per_second === 'number' &&
                Number.isFinite(progress.files_per_second)
                  ? progress.files_per_second
                  : null,
            };
            const prev = state.scan_activity[state.scan_activity.length - 1];
            const changed =
              !prev ||
              prev.files_scanned !== point.files_scanned ||
              prev.directories_scanned !== point.directories_scanned ||
              prev.total_size !== point.total_size ||
              ts - prev.timestamp_ms >= 900;
            if (changed) {
              const combined = [...state.scan_activity, point];
              nextActivity =
                combined.length > MAX_ACTIVITY_POINTS
                  ? combined.slice(combined.length - MAX_ACTIVITY_POINTS)
                  : combined;
            }
          }

          let nextPaths = state.recent_scan_paths;
          if (progress.stage === 'initializing' && !progress.current_path) {
            nextPaths = [];
          } else if (progress.current_path) {
            const entry: ScanPathEntry = {
              path: progress.current_path,
              is_directory: Boolean(progress.current_is_directory),
              stage: progress.stage,
            };
            if (state.recent_scan_paths[0]?.path !== entry.path) {
              const deduped = state.recent_scan_paths.filter((p) => p.path !== entry.path);
              nextPaths = [entry, ...deduped].slice(0, MAX_RECENT_PATHS);
            }
          }

          return {
            scan_progress: progress,
            scan_activity: nextActivity,
            recent_scan_paths: nextPaths,
          };
        }),
      
      setCurrentSession: (current_session) => set({ current_session }),
      
      setCategoryStats: (category_stats) => set({ category_stats: Array.isArray(category_stats) ? category_stats : [] }),
      
      setLargeFiles: (large_files) => set({ large_files: Array.isArray(large_files) ? large_files : [] }),
      
      setDuplicateGroups: (duplicate_groups) => set({ duplicate_groups: Array.isArray(duplicate_groups) ? duplicate_groups : [] }),
      
      setRecommendations: (recommendations) => set({ recommendations: Array.isArray(recommendations) ? recommendations : [], selected_recommendations: new Set() }),

      setSelectedRecommendations: (selected_recommendations) => set({ selected_recommendations: new Set(selected_recommendations) }),

      toggleRecommendation: (id) => set((state) => {
        const newSet = new Set(state.selected_recommendations);
        if (newSet.has(id)) {
          newSet.delete(id);
        } else {
          newSet.add(id);
        }
        return { selected_recommendations: newSet };
      }),
      
      selectAllRecommendations: (risk_level) => set((state) => {
        const newSet = new Set<number>();
        state.recommendations.forEach((rec) => {
          if (!risk_level || rec.risk_level === risk_level) {
            if (rec.is_eligible) newSet.add(rec.id!);
          }
        });
        return { selected_recommendations: newSet };
      }),
      
      clearRecommendationSelection: () => set({ selected_recommendations: new Set() }),
      
      setCleanupHistory: (cleanup_history) => set({ cleanup_history: Array.isArray(cleanup_history) ? cleanup_history : [] }),
      
      addCleanupOperation: (op) => set((state) => ({
        cleanup_history: [op, ...state.cleanup_history],
      })),
      
      updateCleanupOperation: (id, updates) => set((state) => ({
        cleanup_history: state.cleanup_history.map((op) =>
          op.id === id ? { ...op, ...updates } : op
        ),
      })),
      
      setSettings: (settings) => set((state) => ({
        settings: { ...state.settings, ...settings },
      })),

      setReducedMotion: (reduced_motion) => set({ reduced_motion }),
      
      setIsScanning: (is_scanning) => set({ is_scanning }),
      
      setLastError: (last_error) => set({ last_error }),
      
      resetScanData: () => set({
        scan_progress: null,
        current_session: null,
        category_stats: [],
        large_files: [],
        duplicate_groups: [],
        recommendations: [],
        selected_recommendations: new Set(),
        is_scanning: false,
        last_error: null,
        scan_activity: [],
        recent_scan_paths: [],
      }),
    }),
    {
      name: 'spacepilot-settings',
      partialize: (state) => ({
        settings: state.settings,
        reduced_motion: state.reduced_motion,
      }),
    }
  )
);