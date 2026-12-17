import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  HardDrive, 
  Trash2, 
  Eye,
  ChevronDown,
  Download,
  AlertTriangle,
  CheckCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader, CardContent } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { historyApi, cleanerApi } from '@/services/api';
import { useStore } from '@/store';
import type { ScanSession, CleanupOperation, QuarantineRecord } from '@/types';
import './ScanHistory.css';

export default function ScanHistory() {
  const { setCurrentSession } = useStore();
  const navigate = useNavigate();
  const [scanHistory, setScanHistory] = useState<ScanSession[]>([]);
  const [cleanupHistory, setCleanupHistory] = useState<CleanupOperation[]>([]);
  const [quarantineRecords, setQuarantineRecords] = useState<QuarantineRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [restoringId, setRestoringId] = useState<number | null>(null);
  const [restoreMessage, setRestoreMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [activeTab, setActiveTab] = useState<'scans' | 'cleanups' | 'quarantine'>('scans');
  const [expandedScan, setExpandedScan] = useState<number | null>(null);
  
  useEffect(() => {
    loadHistory();
  }, []);
  
  const loadHistory = async () => {
    setLoading(true);
    setError(null);
    try {
      const [scans, cleanups, quarantine] = await Promise.all([
        historyApi.getScanHistory(50),
        historyApi.getCleanupHistory(50),
        historyApi.getQuarantineRecords(50),
      ]);
      setScanHistory(scans);
      setCleanupHistory(cleanups);
      setQuarantineRecords(quarantine);
    } catch (err) {
      setError(`Failed to load history: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setLoading(false);
    }
  };
  
  const formatBytes = (bytes: number): string => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };
  
  const formatDate = (timestamp: number): string => {
    return new Date(timestamp * 1000).toLocaleString();
  };
  
  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'completed': return <Badge variant="green">{status}</Badge>;
      case 'running': return <Badge variant="blue">{status}</Badge>;
      case 'cancelled': return <Badge variant="yellow">{status}</Badge>;
      case 'failed': return <Badge variant="red">{status}</Badge>;
      default: return <Badge variant="gray">{status}</Badge>;
    }
  };
  
  const handleViewScan = async (session: ScanSession) => {
    setCurrentSession(session);
    if (session.drive_letters.length > 0) {
      navigate(`/drives?drive=${session.drive_letters[0]}`);
    }
  };
  
  const handleRestore = async (record: QuarantineRecord) => {
    if (!record.id) return;
    
    if (!window.confirm(`Restore "${record.name}" to its original location?\n\n${record.original_path}`)) {
      return;
    }
    
    setRestoringId(record.id);
    setRestoreMessage(null);
    
    try {
      await cleanerApi.restoreFromQuarantine(record.id);
      setRestoreMessage({ type: 'success', text: `Restored "${record.name}" successfully` });
      await loadHistory();
    } catch (error) {
      setRestoreMessage({ type: 'error', text: `Failed to restore "${record.name}": ${error}` });
      console.error('Failed to restore:', error);
    } finally {
      setRestoringId(null);
    }
  };
  
  return (
    <div className="scan-history">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-surface-900 dark:text-surface-100 mb-2">Scan History</h1>
        <p className="text-surface-500 dark:text-surface-400">View past scans, cleanup operations, and quarantined files</p>
      </div>

      {error && (
        <div role="alert" className="mb-6 p-4 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400" />
            <span className="text-sm text-red-800 dark:text-red-200">{error}</span>
          </div>
          <Button variant="ghost" size="sm" onClick={loadHistory}>Retry</Button>
        </div>
      )}
      
      <div className="flex gap-2 mb-6 border-b border-surface-200 dark:border-surface-700">
        {[
          { id: 'scans', label: 'Scans', icon: HardDrive, count: scanHistory.length },
          { id: 'cleanups', label: 'Cleanups', icon: Trash2, count: cleanupHistory.length },
          { id: 'quarantine', label: 'Quarantine', icon: Download, count: quarantineRecords.length },
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            className={`tab-btn px-4 py-2 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 ${
              activeTab === tab.id 
                ? 'border-primary-600 text-primary-600' 
                : 'border-transparent text-surface-500 hover:text-surface-700 dark:hover:text-surface-300'
            }`}
          >
            <tab.icon className="w-4 h-4" />
            {tab.label}
            <Badge variant="gray" className="text-xs">{tab.count}</Badge>
          </button>
        ))}
      </div>
      
      {activeTab === 'scans' && (
        <div className="space-y-4">
          {loading ? (
            <Card>
              <CardContent className="py-12 text-center">
                <div className="animate-spin rounded-full h-8 w-8 border-4 border-primary-600 border-t-transparent mx-auto mb-4" />
                <p className="text-surface-500 dark:text-surface-400">Loading scan history...</p>
              </CardContent>
            </Card>
          ) : scanHistory.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center">
                <HardDrive className="w-12 h-12 text-surface-300 dark:text-surface-600 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-surface-900 dark:text-surface-100 mb-2">No scan history</h3>
                <p className="text-surface-500 dark:text-surface-400 mb-4">Start a scan from the Dashboard to see history here</p>
                <Button onClick={() => navigate('/')} icon={<HardDrive className="w-4 h-4" />}>
                  Go to Dashboard
                </Button>
              </CardContent>
            </Card>
          ) : (
            scanHistory.map(session => {
              const isExpanded = expandedScan === session.id;
              return (
                <Card key={session.id} className="scan-entry">
                  <CardHeader className="p-4">
                    <div className="flex items-center justify-between gap-4">
                      <button
                        type="button"
                        onClick={() => setExpandedScan(isExpanded ? null : session.id!)}
                        aria-expanded={isExpanded}
                        className="flex items-center gap-4 flex-1 min-w-0 text-left"
                      >
                        <ChevronDown className={`w-5 h-5 text-surface-400 transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
                        <HardDrive className="w-6 h-6 text-primary-600 dark:text-primary-400" />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-3 flex-wrap">
                            <span className="font-medium text-surface-900 dark:text-surface-100 truncate">
                              Scan {session.drive_letters.join(', ')}:
                            </span>
                            <span className="text-sm text-surface-500 dark:text-surface-400">
                              {session.total_files.toLocaleString()} files • {formatBytes(session.total_size)}
                            </span>
                            {getStatusBadge(session.status)}
                          </div>
                          <div className="text-sm text-surface-500 dark:text-surface-400 mt-1">
                            Started: {formatDate(session.started_at)}
                            {session.completed_at && ` • Completed: ${formatDate(session.completed_at)}`}
                            {session.error_count > 0 && ` • ${session.error_count} errors`}
                          </div>
                        </div>
                      </button>
                      <div className="flex items-center gap-2 flex-shrink-0">
                        <Button variant="ghost" size="sm" onClick={() => handleViewScan(session)} icon={<Eye className="w-4 h-4" />}>
                          View
                        </Button>
                      </div>
                    </div>
                  </CardHeader>
                  
                  {isExpanded && (
                    <CardContent className="p-0 pt-4">
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 border-t border-surface-200 dark:border-surface-700">
                        <div>
                          <h4 className="font-medium text-sm text-surface-500 dark:text-surface-400 mb-2">Details</h4>
                          <dl className="space-y-1 text-sm">
                            <div className="flex justify-between">
                              <dt className="text-surface-500 dark:text-surface-400">Total Files</dt>
                              <dd className="font-mono">{session.total_files.toLocaleString()}</dd>
                            </div>
                            <div className="flex justify-between">
                              <dt className="text-surface-500 dark:text-surface-400">Total Directories</dt>
                              <dd className="font-mono">{session.total_directories.toLocaleString()}</dd>
                            </div>
                            <div className="flex justify-between">
                              <dt className="text-surface-500 dark:text-surface-400">Total Size</dt>
                              <dd className="font-mono">{formatBytes(session.total_size)}</dd>
                            </div>
                            <div className="flex justify-between">
                              <dt className="text-surface-500 dark:text-surface-400">Errors</dt>
                              <dd className="font-mono text-red-600 dark:text-red-400">{session.error_count}</dd>
                            </div>
                            <div className="flex justify-between">
                              <dt className="text-surface-500 dark:text-surface-400">Duration</dt>
                              <dd className="font-mono">
                                {session.completed_at 
                                  ? Math.round((session.completed_at - session.started_at) / 60) + ' min'
                                  : 'In progress'}
                              </dd>
                            </div>
                          </dl>
                        </div>
                        <div>
                          <h4 className="font-medium text-sm text-surface-500 dark:text-surface-400 mb-2">Drives</h4>
                          <div className="flex flex-wrap gap-2">
                            {session.drive_letters.map(letter => (
                              <Badge key={letter} variant="blue" className="text-xs">{letter}:</Badge>
                            ))}
                          </div>
                        </div>
                      </div>
                    </CardContent>
                  )}
                </Card>
              );
            })
          )}
        </div>
      )}
      
      {activeTab === 'cleanups' && (
        <div className="space-y-4">
          {loading ? (
            <Card>
              <CardContent className="py-12 text-center">
                <div className="animate-spin rounded-full h-8 w-8 border-4 border-primary-600 border-t-transparent mx-auto mb-4" />
                <p className="text-surface-500 dark:text-surface-400">Loading cleanup history...</p>
              </CardContent>
            </Card>
          ) : cleanupHistory.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center">
                <Trash2 className="w-12 h-12 text-surface-300 dark:text-surface-600 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-surface-900 dark:text-surface-100 mb-2">No cleanup history</h3>
                <p className="text-surface-500 dark:text-surface-400">Cleanup operations will appear here</p>
              </CardContent>
            </Card>
          ) : (
            cleanupHistory.map(operation => (
              <Card key={operation.id} className="cleanup-entry">
                <CardContent className="p-4">
                  <div className="flex items-center justify-between gap-4 flex-wrap">
                    <div className="flex items-center gap-4">
                      <Trash2 className="w-6 h-6 text-red-600 dark:text-red-400" />
                      <div>
                        <div className="flex items-center gap-3 flex-wrap">
                          <span className="font-medium">Cleanup Operation</span>
                          {getStatusBadge(operation.status)}
                          <Badge variant="blue" className="text-xs">{operation.method}</Badge>
                        </div>
                        <div className="text-sm text-surface-500 dark:text-surface-400 mt-1">
                          {operation.succeeded_count} succeeded, {operation.failed_count} failed • {formatBytes(operation.total_size)} total
                        </div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-sm text-surface-500 dark:text-surface-400">
                        {formatDate(operation.started_at)}
                      </div>
                      <div className="font-mono text-sm text-primary-600 dark:text-primary-400">
                        {formatBytes(operation.total_size)} processed
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      )}
      
      {activeTab === 'quarantine' && (
        <div className="space-y-4">
          {restoreMessage && (
            <Card className={restoreMessage.type === 'success' ? 'border-green-200 dark:border-green-800' : 'border-red-200 dark:border-red-800'}>
              <CardContent className="flex items-start gap-3 p-4">
                <div className={`w-5 h-5 mt-0.5 ${restoreMessage.type === 'success' ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}>
                  {restoreMessage.type === 'success' ? <CheckCircle className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
                </div>
                <span className={`text-sm ${restoreMessage.type === 'success' ? 'text-green-800 dark:text-green-400' : 'text-red-800 dark:text-red-400'}`}>
                  {restoreMessage.text}
                </span>
              </CardContent>
            </Card>
          )}
          {loading ? (
            <Card>
              <CardContent className="py-12 text-center">
                <div className="animate-spin rounded-full h-8 w-8 border-4 border-primary-600 border-t-transparent mx-auto mb-4" />
                <p className="text-surface-500 dark:text-surface-400">Loading quarantine records...</p>
              </CardContent>
            </Card>
          ) : quarantineRecords.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center">
                <Download className="w-12 h-12 text-surface-300 dark:text-surface-600 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-surface-900 dark:text-surface-100 mb-2">Quarantine is empty</h3>
                <p className="text-surface-500 dark:text-surface-400">Files moved to quarantine will appear here</p>
              </CardContent>
            </Card>
          ) : (
            quarantineRecords.map(record => (
              <Card key={record.id} className="quarantine-entry">
                <CardContent className="p-4">
                  <div className="flex items-center justify-between gap-4 flex-wrap">
                    <div className="flex items-center gap-4 flex-1 min-w-0">
                      <Download className="w-6 h-6 text-yellow-600 dark:text-yellow-400" />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-3 flex-wrap">
                          <span className="font-mono text-sm truncate">{record.name}</span>
                          <Badge variant="gray" className="text-xs">{formatBytes(record.size)}</Badge>
                        </div>
                        <div className="text-sm text-surface-500 dark:text-surface-400 mt-1 truncate" title={record.original_path}>
                          Original: {record.original_path}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="text-right hidden sm:block">
                        <div className="text-sm text-surface-500 dark:text-surface-400">
                          {formatDate(record.deleted_at)}
                        </div>
                      </div>
                      <Button variant="ghost" size="sm" onClick={() => handleRestore(record)} icon={<Eye className="w-4 h-4" />} disabled={restoringId === record.id}>
                        {restoringId === record.id ? 'Restoring...' : 'Restore'}
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      )}
    </div>
  );
}