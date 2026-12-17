import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { openPath, revealItemInDir } from '@tauri-apps/plugin-opener';
import { 
  Copy, 
  Eye, 
  FolderOpen,
  Hash,
  RefreshCw,
  ChevronDown,
  ChevronRight,
  Trash2,
  Download,
  AlertTriangle,
  CheckCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { VirtualList } from '@/components/ui/VirtualList';
import { analyzerApi, cleanerApi } from '@/services/api';
import { useStore } from '@/store';
import type { CleanupOperation, DuplicateGroup, DuplicateFile } from '@/types';
import './DuplicateFinder.css';

export default function DuplicateFinder() {
  const navigate = useNavigate();
  const { 
    current_session, 
    duplicate_groups, 
    setDuplicateGroups,
    settings,
  } = useStore();
  
  const [loading, setLoading] = useState(false);
  const [cleaning, setCleaning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [minSize, setMinSize] = useState(1024); // 1 KB
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());
  const [selectedFiles, setSelectedFiles] = useState<Set<string>>(new Set());
  const [showConfirm, setShowConfirm] = useState(false);
  const [pendingMethod, setPendingMethod] = useState<'recycle_bin' | 'quarantine'>('recycle_bin');
  const [cleanupResult, setCleanupResult] = useState<CleanupOperation | null>(null);
  
  useEffect(() => {
    if (current_session && duplicate_groups.length === 0) {
      loadDuplicates(minSize);
    }
  }, [current_session]);
  
  const loadDuplicates = async (sizeThreshold = minSize) => {
    if (!current_session) return;
    
    setLoading(true);
    setError(null);
    try {
      const groups = await analyzerApi.findDuplicates(current_session.id!, sizeThreshold);
      setDuplicateGroups(groups);
    } catch (err) {
      setError(`Failed to load duplicates: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setLoading(false);
    }
  };

  const handlePreview = async (path: string) => {
    try {
      await openPath(path);
    } catch (err) {
      setError(`Failed to open file: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleOpenFolder = async (path: string) => {
    try {
      await revealItemInDir(path);
    } catch (err) {
      setError(`Failed to open folder: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const requestCleanup = (method: 'recycle_bin' | 'quarantine') => {
    if (selectedFiles.size === 0 || !current_session) return;
    if (settings.confirm_before_cleanup) {
      setPendingMethod(method);
      setShowConfirm(true);
    } else {
      void confirmCleanup(method);
    }
  };

  const confirmCleanup = async (method: 'recycle_bin' | 'quarantine') => {
    if (!current_session || selectedFiles.size === 0) return;
    setCleaning(true);
    setShowConfirm(false);
    setError(null);
    try {
      const fileRequests = Array.from(selectedFiles).map((path) => ({
        path,
        rec_type: 'duplicate_files',
      }));
      const result = await cleanerApi.cleanupFiles(current_session.id!, fileRequests, method);
      setCleanupResult(result);
      setSelectedFiles(new Set());
      await loadDuplicates(minSize);
    } catch (err) {
      setError(`Cleanup failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setCleaning(false);
    }
  };
  
  const toggleGroup = (hash: string) => {
    setExpandedGroups(prev => {
      const next = new Set(prev);
      if (next.has(hash)) {
        next.delete(hash);
      } else {
        next.add(hash);
      }
      return next;
    });
  };
  
  const toggleFileSelection = (filePath: string) => {
    setSelectedFiles(prev => {
      const next = new Set(prev);
      if (next.has(filePath)) {
        next.delete(filePath);
      } else {
        next.add(filePath);
      }
      return next;
    });
  };
  
  const selectAllButFirst = (group: DuplicateGroup) => {
    setSelectedFiles(prev => {
      const next = new Set(prev);
      group.files.slice(1).forEach(file => next.add(file.path));
      return next;
    });
  };
  
  const formatBytes = (bytes: number): string => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };
  
  const totalReclaimable = duplicate_groups.reduce((sum, g) => sum + g.potential_reclaimable, 0);
  const totalDuplicates = duplicate_groups.reduce((sum, g) => sum + g.file_count - 1, 0);
  
  const FILE_ROW_HEIGHT = 52;
  const FILE_LIST_HEIGHT = 200;
  
  if (!current_session) {
    return (
      <div className="duplicate-finder flex flex-col items-center justify-center h-full p-8 text-center">
        <Copy className="w-16 h-16 text-surface-300 dark:text-surface-600 mb-4" />
        <h2 className="text-xl font-semibold text-surface-900 dark:text-surface-100 mb-2">No Active Scan</h2>
        <p className="text-surface-500 dark:text-surface-400 mb-6">Complete a drive scan to find duplicate files</p>
        <Button onClick={() => navigate('/')} icon={<RefreshCw className="w-4 h-4" />}>
          Back to Dashboard
        </Button>
      </div>
    );
  }
  
  return (
    <div className="duplicate-finder">
      <div className="mb-6">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
          <div>
            <h1 className="text-2xl font-bold text-surface-900 dark:text-surface-100">Duplicate Finder</h1>
            <p className="text-surface-500 dark:text-surface-400">
              {duplicate_groups.length} duplicate groups • {totalDuplicates} duplicate files • {formatBytes(totalReclaimable)} reclaimable
            </p>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <label htmlFor="duplicate-min-size" className="text-sm text-surface-600 dark:text-surface-400">Min size:</label>
              <select
                id="duplicate-min-size"
                value={minSize}
                onChange={(e) => {
                  const nextSize = Number(e.target.value);
                  setMinSize(nextSize);
                  void loadDuplicates(nextSize);
                }}
                className="px-3 py-1.5 text-sm rounded-lg border border-surface-300 dark:border-surface-600 bg-white dark:bg-surface-800"
              >
                <option value={1024}>1 KB</option>
                <option value={1024 * 1024}>1 MB</option>
                <option value={10 * 1024 * 1024}>10 MB</option>
                <option value={100 * 1024 * 1024}>100 MB</option>
                <option value={1024 * 1024 * 1024}>1 GB</option>
              </select>
            </div>
            <Button onClick={() => loadDuplicates(minSize)} disabled={loading} icon={<RefreshCw className="w-4 h-4" />}>
              Refresh
            </Button>
          </div>
        </div>

        {error && (
          <div role="alert" className="mb-4 p-4 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400" />
              <span className="text-sm text-red-800 dark:text-red-200">{error}</span>
            </div>
            <Button variant="ghost" size="sm" onClick={() => loadDuplicates(minSize)}>Retry</Button>
          </div>
        )}
        
        {loading ? (
          <Card>
            <CardContent className="py-12 text-center">
              <div className="animate-spin rounded-full h-8 w-8 border-4 border-primary-600 border-t-transparent mx-auto mb-4" />
              <p className="text-surface-500 dark:text-surface-400">Finding duplicates...</p>
            </CardContent>
          </Card>
        ) : duplicate_groups.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center">
              <Copy className="w-12 h-12 text-surface-300 dark:text-surface-600 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-surface-900 dark:text-surface-100 mb-2">No duplicates found</h3>
              <p className="text-surface-500 dark:text-surface-400">Try lowering the minimum file size</p>
            </CardContent>
          </Card>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
              <Card>
                <CardContent className="py-4 text-center">
                  <div className="text-3xl font-bold text-primary-600 dark:text-primary-400">{duplicate_groups.length}</div>
                  <div className="text-sm text-surface-500 dark:text-surface-400">Duplicate Groups</div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="py-4 text-center">
                  <div className="text-3xl font-bold text-yellow-600 dark:text-yellow-400">{totalDuplicates}</div>
                  <div className="text-sm text-surface-500 dark:text-surface-400">Extra Copies</div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="py-4 text-center">
                  <div className="text-3xl font-bold text-green-600 dark:text-green-400">{formatBytes(totalReclaimable)}</div>
                  <div className="text-sm text-surface-500 dark:text-surface-400">Reclaimable Space</div>
                </CardContent>
              </Card>
            </div>
            
            <div className="space-y-4">
              {duplicate_groups.map((group) => {
                const isExpanded = expandedGroups.has(group.hash);
                const selectedInGroup = group.files.filter(f => selectedFiles.has(f.path));
                
                return (
                  <Card key={group.hash} className="duplicate-group">
                    <CardHeader className="p-4">
                      <div className="flex items-center gap-4">
                        <button
                          onClick={() => toggleGroup(group.hash)}
                          className="p-1 rounded hover:bg-surface-100 dark:hover:bg-surface-800 transition-colors"
                          aria-expanded={isExpanded}
                        >
                          {isExpanded ? <ChevronDown className="w-5 h-5" /> : <ChevronRight className="w-5 h-5" />}
                        </button>
                        <Hash className="w-6 h-6 text-primary-600 dark:text-primary-400" />
                        <div className="flex-1">
                          <div className="flex items-center gap-3">
                            <span className="font-medium">{group.files[0].name}</span>
                            <Badge variant="blue" className="text-xs">{group.file_count} copies</Badge>
                            <Badge variant="green" className="text-xs">{formatBytes(group.size)} each</Badge>
                            <Badge variant="yellow" className="text-xs">{formatBytes(group.potential_reclaimable)} reclaimable</Badge>
                          </div>
                          <div className="text-sm text-surface-500 dark:text-surface-400 font-mono mt-1">
                            {group.hash.substring(0, 16)}...
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          {selectedInGroup.length > 0 && (
                            <Badge variant="blue" className="text-xs">
                              {selectedInGroup.length} selected
                            </Badge>
                          )}
                          <Button 
                            variant="ghost" 
                            size="sm" 
                            onClick={() => selectAllButFirst(group)}
                            disabled={selectedInGroup.length === group.files.length - 1}
                          >
                            Select Duplicates
                          </Button>
                        </div>
                      </div>
                    </CardHeader>
                    
                    {isExpanded && (
                      <CardContent className="p-0 pt-4">
                        {/* Virtualized file list within this group */}
                        <div className="flex border-b border-surface-200 dark:border-surface-700 bg-surface-50 dark:bg-surface-800/50 text-surface-500 dark:text-surface-400 text-xs font-medium uppercase tracking-wider mb-1">
                          <div className="w-10 px-2 py-1 text-center">✓</div>
                          <div className="flex-1 px-2 py-1">File</div>
                          <div className="w-24 px-2 py-1">Size</div>
                          <div className="w-32 px-2 py-1">Modified</div>
                          <div className="w-64 px-2 py-1">Path</div>
                          <div className="w-24 px-2 py-1">Actions</div>
                        </div>
                        
                        <VirtualList
                          items={group.files}
                          itemHeight={FILE_ROW_HEIGHT}
                          containerHeight={FILE_LIST_HEIGHT}
                          overscan={3}
                          getItemKey={(file: DuplicateFile) => file.path}
                          selectedKey={null}
                          ariaLabel={`Duplicate files for group ${group.hash.substring(0, 8)}`}
                          renderItem={(file: DuplicateFile, index: number, _isSelected: boolean) => {
                            const isSelected = selectedFiles.has(file.path);
                            const isFirst = index === 0;
                            return (
                              <div
                                className={`flex items-center gap-2 border-b border-surface-100 dark:border-surface-800 ${isSelected ? 'bg-primary-50 dark:bg-primary-900/20' : 'hover:bg-surface-50 dark:hover:bg-surface-800/50'} transition-colors`}
                                style={{ height: FILE_ROW_HEIGHT }}
                              >
                                <div className="w-10 px-2 py-2 text-center">
                                  <input
                                    type="checkbox"
                                    checked={isSelected}
                                    onChange={() => toggleFileSelection(file.path)}
                                    disabled={isFirst}
                                    className="w-4 h-4 rounded border-surface-300 text-primary-600 focus:ring-primary-500"
                                  />
                                </div>
                                <div className="flex-1 px-2 py-2">
                                  <div className="flex items-center gap-2">
                                    {isFirst && <span className="text-green-600 dark:text-green-400" title="Original (first found)">★</span>}
                                    <span className="font-mono text-sm truncate max-w-[250px]">{file.name}</span>
                                  </div>
                                </div>
                                <div className="w-24 px-2 py-2 font-mono text-sm text-surface-900 dark:text-surface-100">
                                  {formatBytes(file.size)}
                                </div>
                                <div className="w-32 px-2 py-2 text-sm text-surface-500 dark:text-surface-400">
                                  {new Date(file.modified_at * 1000).toLocaleString()}
                                </div>
                                <div className="w-64 px-2 py-2 text-sm text-surface-500 dark:text-surface-400 font-mono truncate max-w-[300px]" title={file.path}>
                                  {file.path}
                                </div>
                                <div className="w-24 px-2 py-2">
                                  <div className="flex items-center gap-1">
                                    <Button 
                                      variant="ghost" 
                                      size="sm" 
                                      onClick={() => handlePreview(file.path)}
                                      icon={<Eye className="w-4 h-4" />}
                                      aria-label="Preview"
                                    />
                                    <Button 
                                      variant="ghost" 
                                      size="sm" 
                                      onClick={() => handleOpenFolder(file.path)}
                                      icon={<FolderOpen className="w-4 h-4" />}
                                      aria-label="Open folder"
                                    />
                                  </div>
                                </div>
                              </div>
                            );
                          }}
                        />
                      </CardContent>
                    )}
                  </Card>
                );
              })}
            </div>
          </>
        )}
      </div>

      {selectedFiles.size > 0 && (
        <div className="fixed bottom-4 left-4 right-4 md:left-auto md:right-4 md:w-96 z-50 animate-slide-up">
          <Card className="shadow-xl border-primary-200 dark:border-primary-800">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Trash2 className="w-5 h-5 text-primary-600 dark:text-primary-400" />
                Clean Selected Duplicates
              </CardTitle>
              <CardDescription>
                {selectedFiles.size} duplicate file(s) selected
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Button
                onClick={() => requestCleanup('recycle_bin')}
                disabled={cleaning}
                className="w-full justify-start gap-2"
                icon={<Trash2 className="w-4 h-4" />}
              >
                {cleaning ? 'Cleaning...' : 'Move to Recycle Bin (Recommended)'}
              </Button>
              <Button
                variant="secondary"
                onClick={() => requestCleanup('quarantine')}
                disabled={cleaning}
                className="w-full justify-start gap-2"
                icon={<Download className="w-4 h-4" />}
              >
                Move to Quarantine
              </Button>
              <Button
                variant="ghost"
                onClick={() => setSelectedFiles(new Set())}
                className="w-full justify-center"
              >
                Clear Selection
              </Button>
            </CardContent>
          </Card>
        </div>
      )}

      {showConfirm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" role="dialog" aria-modal="true" aria-labelledby="confirm-dup-title">
          <Card className="w-full max-w-md">
            <CardHeader>
              <CardTitle id="confirm-dup-title">Confirm Duplicate Cleanup</CardTitle>
              <CardDescription>
                Are you sure you want to {pendingMethod === 'recycle_bin' ? 'move to Recycle Bin' : 'move to Quarantine'} {selectedFiles.size} selected duplicate file(s)?
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Button
                onClick={() => confirmCleanup(pendingMethod)}
                disabled={cleaning}
                className="w-full"
                icon={pendingMethod === 'recycle_bin' ? <Trash2 className="w-4 h-4" /> : <Download className="w-4 h-4" />}
              >
                {pendingMethod === 'recycle_bin' ? 'Confirm Move to Recycle Bin' : 'Confirm Move to Quarantine'}
              </Button>
              <Button
                variant="ghost"
                onClick={() => setShowConfirm(false)}
                className="w-full"
              >
                Cancel
              </Button>
            </CardContent>
          </Card>
        </div>
      )}

      {cleanupResult && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <Card className="w-full max-w-md">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                {cleanupResult.status === 'completed' ? (
                  <CheckCircle className="w-5 h-5 text-green-600" />
                ) : (
                  <AlertTriangle className="w-5 h-5 text-yellow-600" />
                )}
                Cleanup {cleanupResult.status === 'completed' ? 'Completed' : 'Finished with Issues'}
              </CardTitle>
              <CardDescription>
                {cleanupResult.succeeded_count} succeeded, {cleanupResult.failed_count} failed
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button onClick={() => setCleanupResult(null)} className="w-full">
                Close
              </Button>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
