import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { 
  Folder, 
  File, 
  ChevronRight, 
  ChevronDown,
  Download,
  PieChart,
  HardDrive,
  AlertTriangle,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Progress } from '@/components/ui/Progress';
import { analyzerApi, drivesApi } from '@/services/api';
import { useStore } from '@/store';
import type { CategoryStats, Drive, FolderNode, ExtensionStat } from '@/types';
import './DriveAnalysis.css';

type AnalysisTab = 'overview' | 'folders' | 'extensions' | 'large-files';
type BadgeVariant = 'default' | 'green' | 'yellow' | 'red' | 'blue' | 'purple' | 'gray';

export default function DriveAnalysis() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const driveLetter = searchParams.get('drive') || 'C';
  
  const { 
    current_session, 
    category_stats, 
    setCategoryStats,
    large_files, 
    setLargeFiles,
  } = useStore();
  
  const [folderTree, setFolderTree] = useState<FolderNode[]>([]);
  const [extensionStats, setExtensionStats] = useState<ExtensionStat[]>([]);
  const [selectedFolder, setSelectedFolder] = useState<string | null>(null);
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<AnalysisTab>('overview');
  const [drive, setDrive] = useState<Drive | null>(null);
  
  useEffect(() => {
    loadDriveInfo();
    if (current_session) {
      loadAnalysis();
    }
  }, [current_session, driveLetter]);
  
  const loadDriveInfo = async () => {
    try {
      const driveInfo = await drivesApi.getDriveInfo(driveLetter);
      setDrive(driveInfo);
    } catch (err) {
      setError(`Failed to load drive info: ${err instanceof Error ? err.message : String(err)}`);
    }
  };
  
  const loadAnalysis = async () => {
    if (!current_session) return;
    
    setLoading(true);
    setError(null);
    try {
      const [stats, large, folders, extensions] = await Promise.all([
        analyzerApi.analyzeStorage(current_session.id!),
        analyzerApi.getLargeFiles(current_session.id!, 100 * 1024 * 1024, 50),
        analyzerApi.getFolderTree(current_session.id!, driveLetter, 3),
        analyzerApi.getExtensionStats(current_session.id!, driveLetter),
      ]);
      
      setCategoryStats(stats);
      setLargeFiles(large);
      setFolderTree(folders);
      setExtensionStats(extensions);
    } catch (err) {
      setError(`Failed to load analysis: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setLoading(false);
    }
  };
  
  const toggleFolder = (path: string) => {
    setExpandedFolders(prev => {
      const next = new Set(prev);
      if (next.has(path)) {
        next.delete(path);
      } else {
        next.add(path);
      }
      return next;
    });
  };
  
  const renderFolderNode = (node: FolderNode, depth = 0) => {
    const isExpanded = expandedFolders.has(node.path);
    const hasChildren = node.children.length > 0;
    
    return (
      <div key={node.path} className="folder-node">
        <div 
          className="folder-row"
          style={{ paddingLeft: `${depth * 1.5 + 1}rem` }}
          onClick={() => hasChildren ? toggleFolder(node.path) : setSelectedFolder(node.path)}
        >
          {hasChildren && (
            <button 
              className="folder-toggle p-1"
              onClick={(e) => { e.stopPropagation(); toggleFolder(node.path); }}
              aria-expanded={isExpanded}
              aria-label={isExpanded ? 'Collapse' : 'Expand'}
            >
              {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
            </button>
          )}
          {!hasChildren && <span className="w-8" />}
          <Folder className="w-4 h-4 text-blue-500 flex-shrink-0" />
          <span className="folder-name truncate flex-1">{node.name || driveLetter + ':\\'}</span>
          <span className="folder-size font-mono text-sm text-surface-500 dark:text-surface-400">
            {formatBytes(node.size)}
          </span>
          <span className="folder-count text-xs text-surface-400 dark:text-surface-500">
            {node.file_count} files
          </span>
        </div>
        {isExpanded && hasChildren && (
          <div className="folder-children">
            {node.children.map(child => renderFolderNode(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };
  
  const formatBytes = (bytes: number): string => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };
  
  const getCategoryColor = (category: string): BadgeVariant => {
    const colors: Record<string, BadgeVariant> = {
      images: 'blue',
      videos: 'purple',
      audio: 'green',
      documents: 'yellow',
      archives: 'default',
      applications: 'red',
      development: 'blue',
      temporary: 'gray',
      system: 'purple',
      other: 'gray',
    };
    return colors[category] || 'gray';
  };
  
  if (!current_session) {
    return (
      <div className="drive-analysis flex flex-col items-center justify-center h-full p-8 text-center">
        <HardDrive className="w-16 h-16 text-surface-300 dark:text-surface-600 mb-4" />
        <h2 className="text-xl font-semibold text-surface-900 dark:text-surface-100 mb-2">No Active Scan</h2>
        <p className="text-surface-500 dark:text-surface-400 mb-6">Start a scan from the Dashboard to analyze this drive</p>
        <Button onClick={() => navigate('/')} icon={<ChevronRight className="w-4 h-4" />}>
          Back to Dashboard
        </Button>
      </div>
    );
  }
  
  return (
    <div className="drive-analysis">
      <div className="mb-6">
        <div className="flex flex-wrap items-center gap-4 mb-4">
          <div className="flex items-center gap-3 p-4 bg-white dark:bg-surface-900 rounded-xl border border-surface-200 dark:border-surface-700">
            <div className="p-3 bg-primary-100 dark:bg-primary-900/30 rounded-lg">
              <HardDrive className="w-8 h-8 text-primary-600 dark:text-primary-400" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-surface-900 dark:text-surface-100">{driveLetter}:</h1>
              <p className="text-sm text-surface-500 dark:text-surface-400">{drive?.label || 'Local Disk'}</p>
            </div>
          </div>
          
          {drive && (
            <div className="flex-1 min-w-[200px]">
              <Progress 
                value={drive.used_space} 
                max={drive.total_space} 
                showLabel 
                size="md"
              />
              <div className="flex gap-4 text-sm text-surface-500 dark:text-surface-400 mt-1">
                <span>{formatBytes(drive.used_space)} / {formatBytes(drive.total_space)}</span>
                <span>{formatBytes(drive.free_space)} free</span>
              </div>
            </div>
          )}
        </div>
        
        <div className="flex gap-2 border-b border-surface-200 dark:border-surface-700">
          {([
            { id: 'overview', label: 'Overview', icon: PieChart },
            { id: 'folders', label: 'Folders', icon: Folder },
            { id: 'extensions', label: 'Extensions', icon: File },
            { id: 'large-files', label: 'Large Files', icon: Download },
          ] as const).map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`tab-btn px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
                activeTab === tab.id 
                  ? 'border-primary-600 text-primary-600' 
                  : 'border-transparent text-surface-500 hover:text-surface-700 dark:hover:text-surface-300'
              }`}
            >
              <tab.icon className="w-4 h-4 inline mr-1" />
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div role="alert" className="mb-6 p-4 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400" />
            <span className="text-sm text-red-800 dark:text-red-200">{error}</span>
          </div>
          <Button variant="ghost" size="sm" onClick={loadAnalysis}>Retry</Button>
        </div>
      )}
      
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {category_stats.map(stat => (
              <Card key={stat.category} className="text-center">
                <CardContent className="py-6">
                  <div className="text-3xl font-bold text-surface-900 dark:text-surface-100 mb-1">
                    {formatBytes(stat.total_size)}
                  </div>
                  <div className="text-sm text-surface-500 dark:text-surface-400 mb-2">
                    {stat.percentage.toFixed(1)}% of total
                  </div>
                  <Badge variant={getCategoryColor(stat.category) as any} className="text-xs">
                    {stat.category.charAt(0).toUpperCase() + stat.category.slice(1)}
                  </Badge>
                  <div className="mt-2 text-xs text-surface-400 dark:text-surface-500">
                    {stat.count.toLocaleString()} files
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
          
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle>Storage by Category</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {category_stats
                    .sort((a: CategoryStats, b: CategoryStats) => b.total_size - a.total_size)
                    .map(stat => (
                      <div key={stat.category} className="flex items-center gap-3">
                        <Badge 
                          variant={getCategoryColor(stat.category) as any} 
                          className="w-24 text-center text-xs"
                        >
                          {stat.category}
                        </Badge>
                        <Progress 
                          value={stat.total_size} 
                          max={category_stats.reduce((sum: number, s: CategoryStats) => sum + s.total_size, 0)} 
                          showLabel 
                          size="sm"
                          variant={getCategoryColor(stat.category) as any}
                        />
                      </div>
                    ))}
                </div>
              </CardContent>
            </Card>
            
            <Card>
              <CardHeader>
                <CardTitle>Top Extensions</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2 max-h-96 overflow-y-auto">
                  {extensionStats.slice(0, 15).map((stat, index) => (
                    <div key={stat.extension} className="flex items-center gap-3">
                      <span className="w-6 text-right text-sm text-surface-500 dark:text-surface-400">{index + 1}.</span>
                      <span className="font-mono text-sm bg-surface-100 dark:bg-surface-800 px-2 py-0.5 rounded min-w-[80px]">
                        .{stat.extension || '(none)'}
                      </span>
                      <Progress 
                        value={stat.total_size} 
                        max={extensionStats[0]?.total_size || 1} 
                        size="sm"
                      />
                      <span className="text-sm text-surface-500 dark:text-surface-400 w-24 text-right">
                        {formatBytes(stat.total_size)}
                      </span>
                      <span className="text-xs text-surface-400 dark:text-surface-500">
                        {stat.count} files
                      </span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}
      
      {activeTab === 'folders' && (
        <Card>
          <CardHeader>
            <CardTitle>Folder Structure</CardTitle>
            <CardDescription>Click to expand folders, click folder name to select</CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="flex justify-center py-8">
                <div className="animate-spin rounded-full h-8 w-8 border-4 border-primary-600 border-t-transparent" />
              </div>
            ) : folderTree.length === 0 ? (
              <p className="text-center text-surface-500 dark:text-surface-400 py-8">No folder data available for this drive</p>
            ) : (
              <div className="folder-tree max-h-[600px] overflow-y-auto">
                {folderTree.map(node => renderFolderNode(node))}
              </div>
            )}
            {selectedFolder && (
              <div className="mt-4 p-4 bg-primary-50 dark:bg-primary-900/20 rounded-lg border border-primary-200 dark:border-primary-800">
                <p className="font-medium">Selected: <span className="font-mono text-sm">{selectedFolder}</span></p>
              </div>
            )}
          </CardContent>
        </Card>
      )}
      
      {activeTab === 'extensions' && (
        <Card>
          <CardHeader>
            <CardTitle>File Extensions</CardTitle>
          </CardHeader>
          <CardContent>
            {extensionStats.length === 0 ? (
              <p className="text-center text-surface-500 dark:text-surface-400 py-8">No extension statistics available</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-surface-200 dark:border-surface-700">
                      <th className="text-left p-3 font-medium text-surface-500 dark:text-surface-400">#</th>
                      <th className="text-left p-3 font-medium text-surface-500 dark:text-surface-400">Extension</th>
                      <th className="text-left p-3 font-medium text-surface-500 dark:text-surface-400">Files</th>
                      <th className="text-left p-3 font-medium text-surface-500 dark:text-surface-400">Total Size</th>
                      <th className="text-left p-3 font-medium text-surface-500 dark:text-surface-400">Distribution</th>
                    </tr>
                  </thead>
                  <tbody>
                    {extensionStats.slice(0, 50).map((stat, index) => (
                      <tr key={stat.extension} className="border-b border-surface-100 dark:border-surface-800">
                        <td className="p-3 text-sm text-surface-500 dark:text-surface-400">{index + 1}</td>
                        <td className="p-3 font-mono text-sm bg-surface-100 dark:bg-surface-800 px-2 py-0.5 rounded inline-block">
                          .{stat.extension || '(none)'}
                        </td>
                        <td className="p-3 text-sm">{stat.count.toLocaleString()}</td>
                        <td className="p-3 text-sm font-mono">{formatBytes(stat.total_size)}</td>
                        <td className="p-3">
                          <Progress 
                            value={stat.total_size} 
                            max={extensionStats[0]?.total_size || 1} 
                            size="sm"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}
      
      {activeTab === 'large-files' && (
        <Card>
          <CardHeader>
            <CardTitle>Largest Files</CardTitle>
            <CardDescription>Files larger than 100 MB</CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="flex justify-center py-8">
                <div className="animate-spin rounded-full h-8 w-8 border-4 border-primary-600 border-t-transparent" />
              </div>
            ) : large_files.length === 0 ? (
              <p className="text-center text-surface-500 dark:text-surface-400 py-8">No large files found</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-surface-200 dark:border-surface-700">
                      <th className="text-left p-3 font-medium text-surface-500 dark:text-surface-400">#</th>
                      <th className="text-left p-3 font-medium text-surface-500 dark:text-surface-400">File</th>
                      <th className="text-left p-3 font-medium text-surface-500 dark:text-surface-400">Size</th>
                      <th className="text-left p-3 font-medium text-surface-500 dark:text-surface-400">Type</th>
                      <th className="text-left p-3 font-medium text-surface-500 dark:text-surface-400">Modified</th>
                      <th className="text-left p-3 font-medium text-surface-500 dark:text-surface-400">Location</th>
                    </tr>
                  </thead>
                  <tbody>
                    {large_files.map((file, index) => (
                      <tr key={file.path} className="border-b border-surface-100 dark:border-surface-800 hover:bg-surface-50 dark:hover:bg-surface-800/50">
                        <td className="p-3 text-sm text-surface-500 dark:text-surface-400">{index + 1}</td>
                        <td className="p-3">
                          <div className="flex items-center gap-2">
                            <File className="w-4 h-4 text-surface-400" />
                            <span className="truncate max-w-[200px] font-mono text-sm">{file.name}</span>
                          </div>
                        </td>
                        <td className="p-3 font-mono text-sm font-medium">{formatBytes(file.size)}</td>
                        <td className="p-3">
                          <Badge variant="gray" className="text-xs">{file.extension.toUpperCase()}</Badge>
                        </td>
                        <td className="p-3 text-sm text-surface-500 dark:text-surface-400">
                          {new Date(file.modified_at * 1000).toLocaleDateString()}
                        </td>
                        <td className="p-3 text-sm text-surface-500 dark:text-surface-400 truncate max-w-[200px]">
                          {file.parent_path}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}