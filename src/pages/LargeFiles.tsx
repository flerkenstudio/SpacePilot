import { useEffect, useState, useMemo } from 'react';
import { 
  File, 
  FolderOpen, 
  Search,
  ChevronDown,
  ChevronUp,
  RefreshCw,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Select } from '@/components/ui/Select';
import { analyzerApi } from '@/services/api';
import { useStore } from '@/store';
import './LargeFiles.css';

export default function LargeFiles() {
  const { 
    current_session, 
    large_files, 
    setLargeFiles,
  } = useStore();
  
  const [loading, setLoading] = useState(false);
  const [threshold, setThreshold] = useState(100 * 1024 * 1024); // 100 MB
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'size' | 'name' | 'modified' | 'type'>('size');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [filterType, setFilterType] = useState<string>('all');
  
  useEffect(() => {
    if (current_session && large_files.length === 0) {
      loadLargeFiles();
    }
  }, [current_session]);
  
  const loadLargeFiles = async () => {
    if (!current_session) return;
    
    setLoading(true);
    try {
      const files = await analyzerApi.getLargeFiles(current_session.id!, threshold, 500);
      setLargeFiles(files);
    } catch (error) {
      console.error('Failed to load large files:', error);
    } finally {
      setLoading(false);
    }
  };
  
  const handleSort = (field: 'size' | 'name' | 'modified' | 'type') => {
    if (sortBy === field) {
      setSortDir(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(field);
      setSortDir('desc');
    }
  };
  
  const filteredFiles = useMemo(() => {
    let filtered = [...large_files];
    
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(f => 
        f.name.toLowerCase().includes(query) ||
        f.path.toLowerCase().includes(query) ||
        f.extension.toLowerCase().includes(query)
      );
    }
    
    if (filterType !== 'all') {
      filtered = filtered.filter(f => f.category === filterType);
    }
    
    filtered.sort((a, b) => {
      let comparison = 0;
      switch (sortBy) {
        case 'size':
          comparison = a.size - b.size;
          break;
        case 'name':
          comparison = a.name.localeCompare(b.name);
          break;
        case 'modified':
          comparison = a.modified_at - b.modified_at;
          break;
        case 'type':
          comparison = a.extension.localeCompare(b.extension);
          break;
      }
      return sortDir === 'asc' ? comparison : -comparison;
    });
    
    return filtered;
  }, [large_files, searchQuery, filterType, sortBy, sortDir]);
  
  const categories = useMemo(() => {
    const cats = new Set(large_files.map(f => f.category));
    return Array.from(cats).sort();
  }, [large_files]);
  
  const totalSize = large_files.reduce((sum, f) => sum + f.size, 0);
  
  const formatBytes = (bytes: number): string => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };
  
  const getCategoryColor = (category: string) => {
    const colors: Record<string, string> = {
      images: 'blue',
      videos: 'purple',
      audio: 'green',
      documents: 'yellow',
      archives: 'orange',
      applications: 'red',
      development: 'indigo',
      temporary: 'gray',
      system: 'pink',
      other: 'gray',
    };
    return colors[category] || 'gray';
  };
  
  if (!current_session) {
    return (
      <div className="large-files flex flex-col items-center justify-center h-full p-8 text-center">
        <File className="w-16 h-16 text-surface-300 dark:text-surface-600 mb-4" />
        <h2 className="text-xl font-semibold text-surface-900 dark:text-surface-100 mb-2">No Active Scan</h2>
        <p className="text-surface-500 dark:text-surface-400 mb-6">Complete a drive scan to see large files</p>
        <Button onClick={() => window.history.back()} icon={<RefreshCw className="w-4 h-4" />}>
          Back to Dashboard
        </Button>
      </div>
    );
  }
  
  return (
    <div className="large-files">
      <div className="mb-6">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
          <div>
            <h1 className="text-2xl font-bold text-surface-900 dark:text-surface-100">Large Files</h1>
            <p className="text-surface-500 dark:text-surface-400">
              {large_files.length} files larger than {formatBytes(threshold)} • {formatBytes(totalSize)} total
            </p>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <label className="text-sm text-surface-600 dark:text-surface-400">Threshold:</label>
              <select
                value={threshold}
                onChange={(e) => setThreshold(Number(e.target.value))}
                onBlur={loadLargeFiles}
                className="px-3 py-1.5 text-sm rounded-lg border border-surface-300 dark:border-surface-600 bg-white dark:bg-surface-800"
              >
                <option value={100 * 1024 * 1024}>100 MB</option>
                <option value={500 * 1024 * 1024}>500 MB</option>
                <option value={1024 * 1024 * 1024}>1 GB</option>
                <option value={5 * 1024 * 1024 * 1024}>5 GB</option>
              </select>
            </div>
            <Button onClick={loadLargeFiles} disabled={loading} icon={<RefreshCw className="w-4 h-4" />}>
              Refresh
            </Button>
          </div>
        </div>
        
        <div className="flex flex-wrap gap-3">
          <div className="relative flex-1 min-w-[250px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-surface-400" />
            <input
              type="text"
              placeholder="Search files..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 text-sm rounded-lg border border-surface-300 dark:border-surface-600 bg-white dark:bg-surface-800"
            />
          </div>
          
          <Select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            options={[{ value: 'all', label: 'All Types' }, ...categories.map(c => ({ value: c, label: c }))]}
            className="w-48"
          />
          
          <div className="flex gap-1 bg-surface-100 dark:bg-surface-800 rounded-lg p-1">
            {[
              { field: 'size', label: 'Size' },
              { field: 'name', label: 'Name' },
              { field: 'modified', label: 'Modified' },
              { field: 'type', label: 'Type' },
            ].map(({ field, label }) => (
              <button
                key={field}
                onClick={() => handleSort(field as any)}
                className={`px-3 py-1.5 text-sm rounded-md transition-colors flex items-center gap-1 ${
                  sortBy === field
                    ? 'bg-primary-600 text-white'
                    : 'text-surface-600 dark:text-surface-400 hover:bg-surface-200 dark:hover:bg-surface-700'
                }`}
              >
                {label}
                {sortBy === field && (
                  sortDir === 'asc' ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />
                )}
              </button>
            ))}
          </div>
        </div>
      </div>
      
      {loading ? (
        <Card>
          <CardContent className="py-12 text-center">
            <div className="animate-spin rounded-full h-8 w-8 border-4 border-primary-600 border-t-transparent mx-auto mb-4" />
            <p className="text-surface-500 dark:text-surface-400">Loading large files...</p>
          </CardContent>
        </Card>
      ) : filteredFiles.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <File className="w-12 h-12 text-surface-300 dark:text-surface-600 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-surface-900 dark:text-surface-100 mb-2">No large files found</h3>
            <p className="text-surface-500 dark:text-surface-400">Try lowering the size threshold or adjusting filters</p>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Results</CardTitle>
            <CardDescription>{filteredFiles.length} of {large_files.length} files</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-surface-200 dark:border-surface-700 bg-surface-50 dark:bg-surface-800/50">
                    <th className="w-10 p-3 text-center text-surface-500 dark:text-surface-400">#</th>
                    <th 
                      className="text-left p-3 font-medium text-surface-500 dark:text-surface-400 cursor-pointer hover:text-surface-700 dark:hover:text-surface-300"
                      onClick={() => handleSort('name')}
                    >
                      <div className="flex items-center gap-1">
                        File
                        {sortBy === 'name' && (sortDir === 'asc' ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />)}
                      </div>
                    </th>
                    <th 
                      className="text-left p-3 font-medium text-surface-500 dark:text-surface-400 cursor-pointer hover:text-surface-700 dark:hover:text-surface-300"
                      onClick={() => handleSort('size')}
                    >
                      <div className="flex items-center gap-1">
                        Size
                        {sortBy === 'size' && (sortDir === 'asc' ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />)}
                      </div>
                    </th>
                    <th 
                      className="text-left p-3 font-medium text-surface-500 dark:text-surface-400 cursor-pointer hover:text-surface-700 dark:hover:text-surface-300"
                      onClick={() => handleSort('type')}
                    >
                      <div className="flex items-center gap-1">
                        Type
                        {sortBy === 'type' && (sortDir === 'asc' ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />)}
                      </div>
                    </th>
                    <th 
                      className="text-left p-3 font-medium text-surface-500 dark:text-surface-400 cursor-pointer hover:text-surface-700 dark:hover:text-surface-300"
                      onClick={() => handleSort('modified')}
                    >
                      <div className="flex items-center gap-1">
                        Modified
                        {sortBy === 'modified' && (sortDir === 'asc' ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />)}
                      </div>
                    </th>
                    <th className="text-left p-3 font-medium text-surface-500 dark:text-surface-400">Location</th>
                    <th className="text-left p-3 font-medium text-surface-500 dark:text-surface-400">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredFiles.map((file, index) => (
                    <tr key={file.path} className="border-b border-surface-100 dark:border-surface-800 hover:bg-surface-50 dark:hover:bg-surface-800/50">
                      <td className="p-3 text-center text-sm text-surface-500 dark:text-surface-400">{index + 1}</td>
                      <td className="p-3">
                        <div className="flex items-center gap-2">
                          <File className="w-4 h-4 text-surface-400" />
                          <span className="font-mono text-sm truncate max-w-[300px]">{file.name}</span>
                        </div>
                      </td>
                      <td className="p-3 font-mono text-sm font-medium">{formatBytes(file.size)}</td>
                      <td className="p-3">
                        <Badge variant={getCategoryColor(file.category) as any} className="text-xs">
                          {file.category}
                        </Badge>
                        <span className="ml-1 font-mono text-xs text-surface-500 dark:text-surface-400">.{file.extension}</span>
                      </td>
                      <td className="p-3 text-sm text-surface-500 dark:text-surface-400">
                        {new Date(file.modified_at * 1000).toLocaleString()}
                      </td>
                      <td className="p-3 text-sm text-surface-500 dark:text-surface-400 font-mono truncate max-w-[300px]" title={file.parent_path}>
                        {file.parent_path}
                      </td>
                      <td className="p-3">
                        <div className="flex items-center gap-1">
                          <Button 
                            variant="ghost" 
                            size="sm" 
                            icon={<FolderOpen className="w-4 h-4" />}
                            aria-label="Open containing folder"
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}