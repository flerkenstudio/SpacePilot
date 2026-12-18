import { Fragment, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  HardDrive,
  Trash2,
  Eye,
  ChevronDown,
  ChevronRight,
  Download,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { historyApi, cleanerApi } from '@/services/api';
import { useStore } from '@/store';
import type { ScanSession, CleanupOperation, QuarantineRecord } from '@/types';
import { PageHeader } from '@/components/ui/PageHeader';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingState } from '@/components/ui/LoadingState';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { ConfirmationDialog } from '@/components/ui/ConfirmationDialog';
import { formatBytes, formatDateTime, formatDurationSeconds } from '@/utils/format';

export default function ScanHistory() {
  const { setCurrentSession } = useStore();
  const navigate = useNavigate();
  const [scanHistory, setScanHistory] = useState<ScanSession[]>([]);
  const [cleanupHistory, setCleanupHistory] = useState<CleanupOperation[]>([]);
  const [quarantineRecords, setQuarantineRecords] = useState<QuarantineRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [restoringId, setRestoringId] = useState<number | null>(null);
  const [restoreTarget, setRestoreTarget] = useState<QuarantineRecord | null>(null);
  const [restoreMessage, setRestoreMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [activeTab, setActiveTab] = useState<'scans' | 'cleanups' | 'quarantine'>('scans');
  const [expandedScan, setExpandedScan] = useState<number | null>(null);

  useEffect(() => {
    void loadHistory();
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
      setScanHistory(Array.isArray(scans) ? scans : []);
      setCleanupHistory(Array.isArray(cleanups) ? cleanups : []);
      setQuarantineRecords(Array.isArray(quarantine) ? quarantine : []);
    } catch (err) {
      setError(`Failed to load history: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setLoading(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'completed':
        return (
          <StatusBadge variant="green" size="sm">
            {status}
          </StatusBadge>
        );
      case 'running':
        return (
          <StatusBadge variant="blue" size="sm">
            {status}
          </StatusBadge>
        );
      case 'cancelled':
      case 'partial':
        return (
          <StatusBadge variant="yellow" size="sm">
            {status}
          </StatusBadge>
        );
      case 'failed':
        return (
          <StatusBadge variant="red" size="sm">
            {status}
          </StatusBadge>
        );
      default:
        return (
          <StatusBadge variant="gray" size="sm">
            {status}
          </StatusBadge>
        );
    }
  };

  const handleViewScan = (session: ScanSession) => {
    setCurrentSession(session);
    if (session.drive_letters.length > 0) {
      navigate(`/drives?drive=${session.drive_letters[0]}`);
    } else {
      navigate('/drives');
    }
  };

  const confirmRestore = async () => {
    if (!restoreTarget?.id) return;
    const record = restoreTarget;
    setRestoreTarget(null);
    setRestoringId(record.id!);
    setRestoreMessage(null);

    try {
      await cleanerApi.restoreFromQuarantine(record.id!);
      setRestoreMessage({ type: 'success', text: `Restored "${record.name}" successfully` });
      await loadHistory();
    } catch (err) {
      setRestoreMessage({
        type: 'error',
        text: `Failed to restore "${record.name}": ${err instanceof Error ? err.message : String(err)}`,
      });
    } finally {
      setRestoringId(null);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Scan History"
        breadcrumb="History / SQLite Records"
        description="Persisted scan sessions, cleanup operations, and quarantine audit log"
        action={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void loadHistory()}
            disabled={loading}
            icon={<RefreshCw className="w-3.5 h-3.5" />}
          >
            Refresh
          </Button>
        }
      />

      {error && (
        <div role="alert" className="sp-alert sp-alert-error justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 flex-shrink-0" />
            <span>{error}</span>
          </div>
          <Button variant="ghost" size="sm" onClick={() => void loadHistory()}>
            Retry
          </Button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-1 border-b border-[var(--color-border)] pb-1">
        {[
          { id: 'scans', label: 'Scans', icon: HardDrive, count: scanHistory.length },
          { id: 'cleanups', label: 'Cleanups', icon: Trash2, count: cleanupHistory.length },
          { id: 'quarantine', label: 'Quarantine', icon: Download, count: quarantineRecords.length },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as 'scans' | 'cleanups' | 'quarantine')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-[13px] font-medium rounded-md transition-colors ${
                active
                  ? 'bg-[var(--color-primary-subtle)] text-[var(--color-primary)]'
                  : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)]'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
              <Badge variant="gray" size="sm">
                {tab.count}
              </Badge>
            </button>
          );
        })}
      </div>

      {activeTab === 'scans' && (
        <Card padding="none">
          {loading ? (
            <LoadingState message="Loading scan history…" />
          ) : scanHistory.length === 0 ? (
            <EmptyState
              title="No scan history"
              description="Start a scan from the Dashboard to record scan sessions here."
              icon={<HardDrive className="sp-empty-icon" />}
              action={
                <Button size="sm" onClick={() => navigate('/')} icon={<HardDrive className="w-3.5 h-3.5" />}>
                  Go to Dashboard
                </Button>
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="sp-table">
                <thead>
                  <tr>
                    <th className="w-9" />
                    <th>Scan Date</th>
                    <th>Drives</th>
                    <th>Mode</th>
                    <th>Duration</th>
                    <th>Size Scanned</th>
                    <th>Files</th>
                    <th>Status</th>
                    <th className="text-right">Details</th>
                  </tr>
                </thead>
                <tbody>
                  {scanHistory.map((session) => {
                    const isExpanded = expandedScan === session.id;
                    const durationText = session.completed_at
                      ? formatDurationSeconds(session.completed_at - session.started_at)
                      : 'In progress';
                    return (
                      <Fragment key={session.id}>
                        <tr>
                          <td>
                            <button
                              type="button"
                              onClick={() => setExpandedScan(isExpanded ? null : session.id!)}
                              aria-expanded={isExpanded}
                              aria-label={isExpanded ? 'Collapse scan details' : 'Expand scan details'}
                              className="p-1 rounded hover:bg-[var(--color-surface-hover)]"
                            >
                              {isExpanded ? (
                                <ChevronDown className="w-4 h-4" />
                              ) : (
                                <ChevronRight className="w-4 h-4" />
                              )}
                            </button>
                          </td>
                          <td className="text-xs whitespace-nowrap">
                            {formatDateTime(session.started_at)}
                          </td>
                          <td>
                            <div className="flex flex-wrap gap-1">
                              {session.drive_letters.map((letter) => (
                                <Badge key={letter} variant="blue" size="sm">
                                  {letter}:
                                </Badge>
                              ))}
                            </div>
                          </td>
                          <td className="text-xs capitalize text-[var(--color-text-secondary)]">
                            {session.scan_type || 'full'}
                          </td>
                          <td className="font-mono text-xs whitespace-nowrap">{durationText}</td>
                          <td className="font-mono text-xs font-medium whitespace-nowrap">
                            {formatBytes(session.total_size)}
                          </td>
                          <td className="font-mono text-xs whitespace-nowrap">
                            {session.total_files.toLocaleString()}
                          </td>
                          <td>{getStatusBadge(session.status)}</td>
                          <td className="text-right">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleViewScan(session)}
                              icon={<Eye className="w-3.5 h-3.5" />}
                            >
                              Analyze
                            </Button>
                          </td>
                        </tr>
                        {isExpanded && (
                          <tr className="bg-[var(--color-surface-subtle)]">
                            <td colSpan={9} className="px-6 py-3">
                              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                                <div>
                                  <span className="text-[var(--color-text-muted)] block">Directories</span>
                                  <span className="font-mono font-medium">
                                    {session.total_directories.toLocaleString()}
                                  </span>
                                </div>
                                <div>
                                  <span className="text-[var(--color-text-muted)] block">Access Errors</span>
                                  <span className="font-mono font-medium">
                                    {session.error_count}
                                  </span>
                                </div>
                                <div>
                                  <span className="text-[var(--color-text-muted)] block">Started</span>
                                  <span className="font-mono">{formatDateTime(session.started_at)}</span>
                                </div>
                                <div>
                                  <span className="text-[var(--color-text-muted)] block">Completed</span>
                                  <span className="font-mono">
                                    {session.completed_at ? formatDateTime(session.completed_at) : '—'}
                                  </span>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {activeTab === 'cleanups' && (
        <Card padding="none">
          {loading ? (
            <LoadingState message="Loading cleanup history…" />
          ) : cleanupHistory.length === 0 ? (
            <EmptyState
              title="No cleanup history"
              description="Cleanup operations performed in Smart Cleanup or Duplicate Finder will appear here."
              icon={<Trash2 className="sp-empty-icon" />}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="sp-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Method</th>
                    <th>Selected</th>
                    <th>Succeeded</th>
                    <th>Failed</th>
                    <th>Total Size</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {cleanupHistory.map((op) => (
                    <tr key={op.id}>
                      <td className="text-xs whitespace-nowrap">{formatDateTime(op.started_at)}</td>
                      <td>
                        <Badge variant="blue" size="sm">
                          {op.method.replace('_', ' ')}
                        </Badge>
                      </td>
                      <td className="font-mono text-xs">{op.total_selected}</td>
                      <td className="font-mono text-xs text-[var(--color-success)]">
                        {op.succeeded_count}
                      </td>
                      <td className="font-mono text-xs text-[var(--color-error)]">
                        {op.failed_count}
                      </td>
                      <td className="font-mono text-xs font-medium">{formatBytes(op.total_size)}</td>
                      <td>{getStatusBadge(op.status)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {activeTab === 'quarantine' && (
        <div className="space-y-3">
          {restoreMessage && (
            <div
              role="status"
              className={`sp-alert ${
                restoreMessage.type === 'success' ? 'sp-alert-success' : 'sp-alert-error'
              }`}
            >
              {restoreMessage.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 flex-shrink-0" />
              )}
              <span>{restoreMessage.text}</span>
            </div>
          )}

          <Card padding="none">
            {loading ? (
              <LoadingState message="Loading quarantine records…" />
            ) : quarantineRecords.length === 0 ? (
              <EmptyState
                title="Quarantine is empty"
                description="Files moved to quarantine will appear here for safe restoration."
                icon={<Download className="sp-empty-icon" />}
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="sp-table">
                  <thead>
                    <tr>
                      <th>File</th>
                      <th>Size</th>
                      <th>Deleted At</th>
                      <th>Original Path</th>
                      <th className="text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {quarantineRecords.map((record) => (
                      <tr key={record.id}>
                        <td className="font-mono text-xs font-medium">{record.name}</td>
                        <td className="font-mono text-xs">{formatBytes(record.size)}</td>
                        <td className="text-xs text-[var(--color-text-secondary)]">
                          {formatDateTime(record.deleted_at)}
                        </td>
                        <td
                          className="font-mono text-xs text-[var(--color-text-muted)] truncate max-w-[280px]"
                          title={record.original_path}
                        >
                          {record.original_path}
                        </td>
                        <td className="text-right">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setRestoreTarget(record)}
                            disabled={restoringId === record.id}
                            icon={<RotateCcw className="w-3.5 h-3.5" />}
                          >
                            {restoringId === record.id ? 'Restoring…' : 'Restore'}
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}

      <ConfirmationDialog
        open={Boolean(restoreTarget)}
        title="Restore Quarantined File"
        description={
          restoreTarget ? (
            <>
              Restore <span className="font-mono font-medium">{restoreTarget.name}</span> to{' '}
              <span className="font-mono text-xs break-all">{restoreTarget.original_path}</span>?
            </>
          ) : undefined
        }
        onConfirm={() => void confirmRestore()}
        onCancel={() => setRestoreTarget(null)}
        confirmLabel="Restore"
        variant="primary"
      />
    </div>
  );
}
