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
  AppState 
} from '@/types';

interface StoreActions {
  setDrives: (drives: Drive[]) => void;
  setSelectedDrives: (drives: string[]) => void;
  toggleDrive: (letter: string) => void;
  setScanProgress: (progress: ScanProgress | null) => void;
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
      }),
    }),
    {
      name: 'spacepilot-settings',
      partialize: (state) => ({ settings: state.settings }),
    }
  )
);