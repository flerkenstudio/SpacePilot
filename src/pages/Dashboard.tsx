import { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  HardDrive, 
  Trash2, 
  AlertTriangle,
  CheckCircle,
  RefreshCw,
  Play,
  ExternalLink,
  Copy,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Progress } from '@/components/ui/Progress';
import { drivesApi, scannerApi } from '@/services/api';
import { useStore } from '@/store';
import type { UnlistenFn } from '@/types';
import './Dashboard.css';

export default function Dashboard() {
  const navigate = useNavigate();
  const { 
    drives, 
    setDrives, 
    selected_drives, 
    setSelectedDrives, 
    toggleDrive,
    scan_progress,
    setScanProgress,
    setCurrentSession,
    is_scanning,
    setIsScanning,
    setLastError,
    resetScanData,
  } = useStore();
  
  const [loading, setLoading] = useState(true);
  const unlistenRefs = useRef<UnlistenFn[]>([]);
  
  useEffect(() => {
    loadDrives();
    loadLastScan();
    
    const setupListeners = async () => {
      const unlistenProgress = await scannerApi.onScanProgress((progress) => {
        setScanProgress(progress);
      });
      unlistenRefs.current.push(unlistenProgress);
      
      const unlistenCompleted = await scannerApi.onScanCompleted((session) => {
        setCurrentSession(session);
        setIsScanning(false);
      });
      unlistenRefs.current.push(unlistenCompleted);
      
      const unlistenError = await scannerApi.onScanError((error) => {
        setLastError(`Scan error: ${error}`);
        setIsScanning(false);
      });
      unlistenRefs.current.push(unlistenError);
      
      const unlistenCancelled = await scannerApi.onScanCancelled(() => {
        setIsScanning(false);
      });
      unlistenRefs.current.push(unlistenCancelled);
    };
    
    setupListeners();
    
    return () => {
      unlistenRefs.current.forEach((unlisten) => {
        try {
          unlisten();
        } catch (e) {
          // Ignore cleanup errors
        }
      });
      unlistenRefs.current = [];
    };
  }, []);
  
  const loadDrives = async () => {
    try {
      const drivesData = await drivesApi.getDrives();
      setDrives(drivesData);
      
      const fixedDrives = drivesData
        .filter(d => d.drive_type === 'fixed' && d.is_accessible)
        .map(d => d.letter);
      
      if (fixedDrives.length > 0) {
        setSelectedDrives(fixedDrives);
      }
    } catch (error) {
      setLastError(`Failed to load drives: ${error}`);
    } finally {
      setLoading(false);
    }
  };
  
  const loadLastScan = async () => {
    // Would load from history
  };
  
  const handleScanAll = async () => {
    const fixedDrives = drives
      .filter(d => d.drive_type === 'fixed' && d.is_accessible)
      .map(d => d.letter);
    
    if (fixedDrives.length === 0) {
      setLastError('No accessible fixed drives found');
      return;
    }
    
    setSelectedDrives(fixedDrives);
    await startScan(fixedDrives);
  };
  
  const handleScanSelected = async () => {
    if (selected_drives.length === 0) {
      setLastError('No drives selected');
      return;
    }
    
    await startScan(selected_drives);
  };
  
  const startScan = async (driveLetters: string[]) => {
    try {
      setIsScanning(true);
      resetScanData();
      const session = await scannerApi.startScan(driveLetters);
      setCurrentSession(session);
      navigate('/drives');
    } catch (error) {
      setLastError(`Scan failed: ${error}`);
      setIsScanning(false);
    }
  };
  
  const handleCancelScan = async () => {
    try {
      await scannerApi.cancelScan();
    } catch (error) {
      setLastError(`Failed to cancel scan: ${error}`);
    }
  };
  
  const totalSpace = drives.reduce((sum, d) => sum + d.total_space, 0);
  const usedSpace = drives.reduce((sum, d) => sum + d.used_space, 0);
  const freeSpace = drives.reduce((sum, d) => sum + d.free_space, 0);
  const usagePercent = totalSpace > 0 ? (usedSpace / totalSpace) * 100 : 0;
  
  const formatBytes = (bytes: number): string => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };
  
  const getDriveTypeLabel = (type: string) => {
    switch (type) {
      case 'fixed': return 'Local Disk';
      case 'removable': return 'Removable';
      case 'network': return 'Network';
      case 'cdrom': return 'CD/DVD';
      default: return 'Unknown';
    }
  };
  
  const getDriveTypeColor = (type: string) => {
    switch (type) {
      case 'fixed': return 'blue';
      case 'removable': return 'green';
      case 'network': return 'purple';
      case 'cdrom': return 'gray';
      default: return 'gray';
    }
  };
  
  if (loading) {
    return (
      <div className="dashboard flex items-center justify-center h-full">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-primary-600 border-t-transparent" />
      </div>
    );
  }
  
  return (
    <div className="dashboard">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        <Card>
          <CardContent className="flex items-center gap-4">
            <div className="p-4 bg-primary-100 dark:bg-primary-900/30 rounded-xl">
              <HardDrive className="w-8 h-8 text-primary-600 dark:text-primary-400" />
            </div>
            <div>
              <p className="text-3xl font-bold text-surface-900 dark:text-surface-100">{formatBytes(totalSpace)}</p>
              <p className="text-sm text-surface-500 dark:text-surface-400">Total Storage</p>
            </div>
          </CardContent>
        </Card>
        
        <Card>
          <CardContent className="flex items-center gap-4">
            <div className="p-4 bg-blue-100 dark:bg-blue-900/30 rounded-xl">
              <AlertTriangle className="w-8 h-8 text-blue-600 dark:text-blue-400" />
            </div>
            <div>
              <p className="text-3xl font-bold text-surface-900 dark:text-surface-100">{formatBytes(usedSpace)}</p>
              <p className="text-sm text-surface-500 dark:text-surface-400">Used Space</p>
            </div>
          </CardContent>
        </Card>
        
        <Card>
          <CardContent className="flex items-center gap-4">
            <div className="p-4 bg-green-100 dark:bg-green-900/30 rounded-xl">
              <CheckCircle className="w-8 h-8 text-green-600 dark:text-green-400" />
            </div>
            <div>
              <p className="text-3xl font-bold text-surface-900 dark:text-surface-100">{formatBytes(freeSpace)}</p>
              <p className="text-sm text-surface-500 dark:text-surface-400">Free Space</p>
            </div>
          </CardContent>
        </Card>
      </div>
      
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
        <Card>
          <CardHeader>
            <CardTitle>Storage Overview</CardTitle>
            <CardDescription>Overall storage usage across all drives</CardDescription>
          </CardHeader>
          <CardContent>
            <Progress value={usedSpace} max={totalSpace} showLabel variant="default" size="lg" />
            <div className="flex justify-between text-sm text-surface-500 dark:text-surface-400 mt-2">
              <span>{usagePercent.toFixed(1)}% used</span>
              <span>{formatBytes(freeSpace)} free</span>
            </div>
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader>
            <CardTitle>Quick Actions</CardTitle>
            <CardDescription>Common tasks and shortcuts</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Button 
              onClick={handleScanAll} 
              disabled={is_scanning}
              className="w-full justify-start gap-3"
              icon={<Play className="w-5 h-5" />}
            >
              Scan All Drives
            </Button>
            <Button 
              variant="secondary"
              onClick={handleScanSelected} 
              disabled={is_scanning || selected_drives.length === 0}
              className="w-full justify-start gap-3"
              icon={<HardDrive className="w-5 h-5" />}
            >
              Scan Selected ({selected_drives.length})
            </Button>
            <Button 
              variant="ghost"
              onClick={() => navigate('/cleanup')}
              className="w-full justify-start gap-3"
              icon={<Trash2 className="w-5 h-5" />}
            >
              View Cleanup Recommendations
            </Button>
            <Button 
              variant="ghost"
              onClick={() => navigate('/duplicates')}
              className="w-full justify-start gap-3"
              icon={<Copy className="w-5 h-5" />}
            >
              Find Duplicate Files
            </Button>
          </CardContent>
        </Card>
      </div>
      
      {is_scanning && scan_progress && (
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>Scan in Progress</CardTitle>
            <CardDescription>Scanning {scan_progress.files_scanned.toLocaleString()} files...</CardDescription>
          </CardHeader>
          <CardContent>
            <Progress 
              value={scan_progress.files_scanned} 
              max={Math.max(scan_progress.files_scanned + 1000, scan_progress.files_scanned)} 
              showLabel 
              size="lg"
            />
            <p className="text-sm text-surface-500 dark:text-surface-400 mt-2 font-mono truncate">
              {scan_progress.current_path}
            </p>
            <Button variant="secondary" onClick={handleCancelScan} className="mt-4" icon={<RefreshCw className="w-4 h-4" />}>
              Cancel Scan
            </Button>
          </CardContent>
        </Card>
      )}
      
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <CardTitle>Connected Drives</CardTitle>
            <CardDescription>{drives.length} drive(s) detected</CardDescription>
          </div>
          <Button variant="ghost" size="sm" onClick={loadDrives} icon={<RefreshCw className="w-4 h-4" />}>
            Refresh
          </Button>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-surface-200 dark:border-surface-700">
                  <th className="text-left p-4 font-medium text-surface-500 dark:text-surface-400">Drive</th>
                  <th className="text-left p-4 font-medium text-surface-500 dark:text-surface-400">Label</th>
                  <th className="text-left p-4 font-medium text-surface-500 dark:text-surface-400">Type</th>
                  <th className="text-left p-4 font-medium text-surface-500 dark:text-surface-400">File System</th>
                  <th className="text-left p-4 font-medium text-surface-500 dark:text-surface-400">Usage</th>
                  <th className="text-left p-4 font-medium text-surface-500 dark:text-surface-400">Status</th>
                  <th className="text-left p-4 font-medium text-surface-500 dark:text-surface-400">Actions</th>
                </tr>
              </thead>
              <tbody>
                {drives.map((drive) => (
                  <tr key={drive.letter} className="border-b border-surface-100 dark:border-surface-800 hover:bg-surface-50 dark:hover:bg-surface-800/50">
                    <td className="p-4 font-mono text-lg font-medium">{drive.letter}:</td>
                    <td className="p-4">{drive.label || '—'}</td>
                    <td className="p-4">
                      <Badge variant={getDriveTypeColor(drive.drive_type) as any}>
                        {getDriveTypeLabel(drive.drive_type)}
                      </Badge>
                    </td>
                    <td className="p-4 font-mono text-sm">{drive.filesystem || '—'}</td>
                    <td className="p-4">
                      <div className="w-48">
                        <Progress 
                          value={drive.used_space} 
                          max={drive.total_space} 
                          showLabel 
                          size="sm"
                        />
                      </div>
                    </td>
                    <td className="p-4">
                      {drive.is_accessible ? (
                        <Badge variant="green">Accessible</Badge>
                      ) : (
                        <Badge variant="red">Inaccessible</Badge>
                      )}
                    </td>
                    <td className="p-4">
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={selected_drives.includes(drive.letter)}
                          onChange={() => toggleDrive(drive.letter)}
                          disabled={!drive.is_accessible || drive.drive_type !== 'fixed'}
                          className="w-4 h-4 rounded border-surface-300 text-primary-600 focus:ring-primary-500"
                        />
                        <Button 
                          variant="ghost" 
                          size="sm" 
                          onClick={() => navigate(`/drives?drive=${drive.letter}`)}
                          disabled={!drive.is_accessible}
                          icon={<ExternalLink className="w-4 h-4" />}
                        >
                          Analyze
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}