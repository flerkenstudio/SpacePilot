import { useEffect, useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { revealItemInDir } from '@tauri-apps/plugin-opener';
import {
  Trash2,
  Shield,
  AlertTriangle,
  CheckCircle2,
  Info,
  Download,
  RefreshCw,
  FolderOpen,
  RotateCcw,
  Eye,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { MetricCard } from '@/components/ui/MetricCard';
import { EmptyState } from '@/components/ui/EmptyState';
import { analyzerApi, recommendationsApi, cleanerApi, historyApi } from '@/services/api';
import { useStore } from '@/store';
import type { CleanupOperation, QuarantineRecord, Recommendation } from '@/types';
import { PageHeader } from '@/components/ui/PageHeader';
import { LoadingState } from '@/components/ui/LoadingState';
import { ConfirmationDialog } from '@/components/ui/ConfirmationDialog';
import { formatBytes, formatDateTime } from '@/utils/format';

export default function SmartCleanup() {
  const navigate = useNavigate();
  const {
    current_session,
    recommendations,
    setRecommendations,
    selected_recommendations,
    setSelectedRecommendations,
    toggleRecommendation,
    selectAllRecommendations,
    clearRecommendationSelection,
    settings,
    setLastError,
  } = useStore();

  const [activeTab, setActiveTab] = useState<'recommendations' | 'quarantine'>('recommendations');
  const [loading, setLoading] = useState(false);
  const [cleaning, setCleaning] = useState(false);
  const [cleanupResult, setCleanupResult] = useState<CleanupOperation | null>(null);
  const [showConfirm, setShowConfirm] = useState(false);
  const [pendingMethod, setPendingMethod] = useState<'recycle_bin' | 'quarantine'>(() => {
    const saved = typeof window !== 'undefined' ? window.localStorage.getItem('spacepilot-cleanup-method') : null;
    return saved === 'quarantine' ? 'quarantine' : 'recycle_bin';
  });
  const [filterRisk, setFilterRisk] = useState<'all' | 'green' | 'yellow' | 'red'>('all');
  const [filterType, setFilterType] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'size' | 'risk' | 'name'>('risk');
  const [previewRec, setPreviewRec] = useState<Recommendation | null>(null);

  const [quarantineRecords, setQuarantineRecords] = useState<QuarantineRecord[]>([]);
  const [quarantineSize, setQuarantineSize] = useState(0);
  const [quarantineLoading, setQuarantineLoading] = useState(false);
  const [restoreTarget, setRestoreTarget] = useState<QuarantineRecord | null>(null);
  const [restoringId, setRestoringId] = useState<number | null>(null);

  const riskLevels = ['green', 'yellow', 'red'] as const;

  useEffect(() => {
    if (current_session?.id && recommendations.length === 0) {
      void loadRecommendations(false);
    }
    void loadQuarantine();
  }, [current_session?.id]);

  const loadRecommendations = async (forceReanalyze = false) => {
    if (!current_session?.id) return;

    setLoading(true);
    try {
      let recs: Recommendation[];
      if (forceReanalyze) {
        recs = await analyzerApi.generateRecommendations(current_session.id);
      } else {
        recs = await recommendationsApi.getRecommendations(current_session.id);
        if (Array.isArray(recs) && recs.length === 0 && current_session.status === 'completed') {
          recs = await analyzerApi.generateRecommendations(current_session.id);
        }
      }
      setRecommendations(Array.isArray(recs) ? recs : []);
    } catch (error) {
      setLastError(`Failed to load recommendations: ${error}`);
    } finally {
      setLoading(false);
    }
  };

  const loadQuarantine = async () => {
    setQuarantineLoading(true);
    try {
      const [records, size] = await Promise.all([
        historyApi.getQuarantineRecords(100),
        cleanerApi.getQuarantineSize(),
      ]);
      setQuarantineRecords(Array.isArray(records) ? records : []);
      setQuarantineSize(typeof size === 'number' ? size : 0);
    } catch {
      // Ignore if backend unavailable
    } finally {
      setQuarantineLoading(false);
    }
  };

  const requestCleanup = (method: 'recycle_bin' | 'quarantine') => {
    if (settings.confirm_before_cleanup) {
      setPendingMethod(method);
      setShowConfirm(true);
    } else {
      void confirmCleanup(method);
    }
  };

  const confirmCleanup = async (method: 'recycle_bin' | 'quarantine' = 'recycle_bin') => {
    if (!current_session?.id) return;
    const selectedRecs = recommendations.filter((r) => selected_recommendations.has(r.id!));
    const fileRequests = selectedRecs.map((r) => ({ path: r.path, rec_type: r.rec_type }));

    setCleaning(true);
    setShowConfirm(false);

    try {
      const result = await cleanerApi.cleanupFiles(current_session.id, fileRequests, method);
      setCleanupResult(result);
      clearRecommendationSelection();
      setPreviewRec(null);
      await loadRecommendations(false);
      await loadQuarantine();
    } catch (error) {
      setLastError(`Cleanup failed: ${error}`);
    } finally {
      setCleaning(false);
    }
  };

  const confirmRestore = async () => {
    if (!restoreTarget?.id) return;
    const id = restoreTarget.id;
    setRestoringId(id);
    setRestoreTarget(null);
    try {
      await cleanerApi.restoreFromQuarantine(id);
      await loadQuarantine();
    } catch (error) {
      setLastError(`Failed to restore "${restoreTarget.name}": ${error}`);
    } finally {
      setRestoringId(null);
    }
  };

  const filteredRecommendations = useMemo(() => {
    let filtered = [...recommendations];

    if (filterRisk !== 'all') {
      filtered = filtered.filter((r) => r.risk_level === filterRisk);
    }

    if (filterType !== 'all') {
      filtered = filtered.filter((r) => r.rec_type === filterType);
    }

    filtered.sort((a, b) => {
      switch (sortBy) {
        case 'size':
          return b.size - a.size;
        case 'risk': {
          const riskOrder = { red: 0, yellow: 1, green: 2 };
          return (riskOrder[a.risk_level] ?? 3) - (riskOrder[b.risk_level] ?? 3);
        }
        case 'name':
          return a.name.localeCompare(b.name);
        default:
          return 0;
      }
    });

    return filtered;
  }, [recommendations, filterRisk, filterType, sortBy]);

  const eligibleFiltered = useMemo(
    () => filteredRecommendations.filter((r) => r.is_eligible && r.id !== undefined),
    [filteredRecommendations]
  );
  const allFilteredSelected =
    eligibleFiltered.length > 0 &&
    eligibleFiltered.every((r) => selected_recommendations.has(r.id!));

  const selectedItems = recommendations.filter((r) => selected_recommendations.has(r.id!));
  const selectedSize = selectedItems.reduce((sum, r) => sum + r.size, 0);
  const selectedReclaimable = selectedItems.reduce((sum, r) => sum + r.estimated_reclaimable, 0);
  const totalReclaimable = recommendations.reduce((sum, r) => sum + r.estimated_reclaimable, 0);

  const riskCounts = useMemo(() => {
    return riskLevels.reduce((acc, level) => {
      acc[level] = recommendations.filter((r) => r.risk_level === level).length;
      return acc;
    }, {} as Record<string, number>);
  }, [recommendations]);

  const types = useMemo(() => {
    const typeSet = new Set(recommendations.map((r) => r.rec_type));
    return Array.from(typeSet).sort();
  }, [recommendations]);

  const getRiskIcon = (level: string) => {
    switch (level) {
      case 'green':
        return <CheckCircle2 className="w-3.5 h-3.5 text-[var(--color-success)]" />;
      case 'yellow':
        return <AlertTriangle className="w-3.5 h-3.5 text-[var(--color-warning)]" />;
      case 'red':
        return <Shield className="w-3.5 h-3.5 text-[var(--color-error)]" />;
      default:
        return <Info className="w-3.5 h-3.5 text-[var(--color-primary)]" />;
    }
  };

  const getRiskLabel = (level: string) => {
    switch (level) {
      case 'green':
        return 'Safe';
      case 'yellow':
        return 'Review';
      case 'red':
        return 'Protected';
      default:
        return 'Unknown';
    }
  };

  const formatRecType = (type: string) =>
    type
      .split('_')
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');

  if (!current_session) {
    return (
      <Card>
        <EmptyState
          title="No Active Scan"
          description="Complete a drive scan from the Dashboard to generate defensible cleanup recommendations."
          icon={<Shield className="sp-empty-icon" />}
          action={
            <Button size="sm" onClick={() => navigate('/')} icon={<RefreshCw className="w-3.5 h-3.5" />}>
              Back to Dashboard
            </Button>
          }
        />
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Smart Cleanup"
        breadcrumb="Cleanup / Safe File Hygiene"
        description={`${recommendations.length} recommendations • ${formatBytes(totalReclaimable)} potentially recoverable`}
        action={
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void loadRecommendations(true)}
              disabled={loading}
              icon={<RefreshCw className="w-3.5 h-3.5" />}
            >
              Re-analyze
            </Button>
          </div>
        }
      />

      {/* Compact Metric Strip */}
      <div className="sp-grid-4">
        <MetricCard
          label="Safe Items"
          value={riskCounts.green || 0}
          subtext="Eligible for cleanup"
          icon={<CheckCircle2 className="w-4 h-4" />}
          variant="success"
        />
        <MetricCard
          label="Review Required"
          value={riskCounts.yellow || 0}
          subtext="Verify before removing"
          icon={<AlertTriangle className="w-4 h-4" />}
          variant="warning"
        />
        <MetricCard
          label="Protected / Locked"
          value={riskCounts.red || 0}
          subtext="Advisory only (blocked)"
          icon={<Shield className="w-4 h-4" />}
          variant="error"
        />
        <MetricCard
          label="Quarantine Storage"
          value={formatBytes(quarantineSize)}
          subtext={`${quarantineRecords.length} quarantined item(s)`}
          icon={<Download className="w-4 h-4" />}
          variant="primary"
        />
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 border-b border-[var(--color-border)] pb-1">
        <button
          type="button"
          onClick={() => setActiveTab('recommendations')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-[13px] font-medium rounded-md transition-colors ${
            activeTab === 'recommendations'
              ? 'bg-[var(--color-primary-subtle)] text-[var(--color-primary)]'
              : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)]'
          }`}
        >
          <Trash2 className="w-4 h-4" />
          Recommendations
          <Badge variant="gray" size="sm">{recommendations.length}</Badge>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('quarantine')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-[13px] font-medium rounded-md transition-colors ${
            activeTab === 'quarantine'
              ? 'bg-[var(--color-primary-subtle)] text-[var(--color-primary)]'
              : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)]'
          }`}
        >
          <RotateCcw className="w-4 h-4" />
          Quarantine & Restore
          <Badge variant="gray" size="sm">{quarantineRecords.length}</Badge>
        </button>
      </div>

      {activeTab === 'recommendations' && (
        <>
          {/* Filter & Action Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex gap-1 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-md p-0.5">
                {(['all', ...riskLevels] as const).map((level) => (
                  <button
                    key={level}
                    type="button"
                    onClick={() => setFilterRisk(level)}
                    className={`px-2.5 py-1 text-xs font-medium rounded transition-colors ${
                      filterRisk === level
                        ? 'bg-[var(--color-primary)] text-white'
                        : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)]'
                    }`}
                  >
                    {level === 'all' ? 'All' : getRiskLabel(level)}
                  </button>
                ))}
              </div>

              <select
                aria-label="Filter by recommendation type"
                value={filterType}
                onChange={(e) => setFilterType(e.target.value)}
                className="sp-select w-40 h-8 text-xs"
              >
                <option value="all">All Types</option>
                {types.map((type) => (
                  <option key={type} value={type}>
                    {formatRecType(type)}
                  </option>
                ))}
              </select>

              <select
                aria-label="Sort recommendations"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'size' | 'risk' | 'name')}
                className="sp-select w-32 h-8 text-xs"
              >
                <option value="risk">Sort: Risk</option>
                <option value="size">Sort: Size</option>
                <option value="name">Sort: Name</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => selectAllRecommendations('green')}
                disabled={(riskCounts.green || 0) === 0}
              >
                Select All Safe
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={clearRecommendationSelection}
                disabled={selected_recommendations.size === 0}
              >
                Clear Selection
              </Button>
            </div>
          </div>

          {/* Inline Selection Action Bar */}
          {selectedItems.length > 0 && (
            <Card padding="sm" className="border-[var(--color-primary)] bg-[var(--color-surface-subtle)] sp-fade-in-up">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-[13px]">
                  <span className="font-semibold text-[var(--color-text-primary)]">
                    {selectedItems.length} item(s) selected
                  </span>
                  <span className="text-[var(--color-text-secondary)] ml-2 font-mono text-xs">
                    {formatBytes(selectedSize)} total • {formatBytes(selectedReclaimable)} reclaimable
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant={pendingMethod === 'recycle_bin' ? 'primary' : 'secondary'}
                    size="sm"
                    onClick={() => requestCleanup('recycle_bin')}
                    disabled={cleaning}
                    icon={<Trash2 className="w-3.5 h-3.5" />}
                  >
                    {cleaning ? 'Cleaning…' : 'Move to Recycle Bin (Recommended)'}
                  </Button>
                  <Button
                    variant={pendingMethod === 'quarantine' ? 'primary' : 'secondary'}
                    size="sm"
                    onClick={() => requestCleanup('quarantine')}
                    disabled={cleaning}
                    icon={<Download className="w-3.5 h-3.5" />}
                  >
                    Move to Quarantine
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={clearRecommendationSelection}
                  >
                    Cancel
                  </Button>
                </div>
              </div>
            </Card>
          )}

          {loading ? (
            <Card>
              <LoadingState message="Analyzing cleanup candidates…" />
            </Card>
          ) : filteredRecommendations.length === 0 ? (
            <Card>
              <EmptyState
                title="No recommendations match your filters"
                description="Try adjusting your risk or type filters, or run Re-analyze."
                icon={<Shield className="sp-empty-icon" />}
              />
            </Card>
          ) : (
            <div className={`grid grid-cols-1 ${previewRec ? 'xl:grid-cols-3' : ''} gap-3`}>
              <Card padding="none" className={previewRec ? 'xl:col-span-2' : ''}>
                <div className="sp-card-header flex items-center justify-between">
                  <div>
                    <CardTitle>Recommendations</CardTitle>
                    <CardDescription>{filteredRecommendations.length} item(s)</CardDescription>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="sp-table">
                    <thead>
                      <tr>
                        <th className="w-10 text-center">
                          <input
                            type="checkbox"
                            aria-label="Select all filtered recommendations"
                            checked={allFilteredSelected}
                            disabled={eligibleFiltered.length === 0}
                            onChange={(e) => {
                              const next = new Set(selected_recommendations);
                              if (e.target.checked) {
                                eligibleFiltered.forEach((r) => next.add(r.id!));
                              } else {
                                eligibleFiltered.forEach((r) => next.delete(r.id!));
                              }
                              setSelectedRecommendations(next);
                            }}
                            className="w-4 h-4 rounded border-[var(--color-border)] text-[var(--color-primary)] disabled:opacity-40"
                          />
                        </th>
                        <th>File</th>
                        <th>Type</th>
                        <th>Risk</th>
                        <th>Size</th>
                        <th>Reclaimable</th>
                        <th>Evidence / Reason</th>
                        <th className="text-right">Details</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredRecommendations.map((rec) => {
                        const isSelected =
                          rec.id !== undefined && selected_recommendations.has(rec.id);
                        return (
                          <tr
                            key={rec.id ?? rec.path}
                            className={isSelected ? 'bg-[var(--color-primary-subtle)]' : ''}
                          >
                            <td className="text-center">
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => rec.id !== undefined && toggleRecommendation(rec.id)}
                                disabled={!rec.is_eligible}
                                aria-label={`Select ${rec.name}`}
                                className="w-4 h-4 rounded border-[var(--color-border)] text-[var(--color-primary)] disabled:opacity-40"
                              />
                            </td>
                            <td>
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono text-xs truncate max-w-[180px]" title={rec.path}>
                                  {rec.name}
                                </span>
                                {!rec.is_eligible && (
                                  <span title="Protected — cannot be cleaned">
                                    <Shield className="w-3.5 h-3.5 text-[var(--color-error)]" />
                                  </span>
                                )}
                              </div>
                            </td>
                            <td>
                              <Badge variant="gray" size="sm">
                                {formatRecType(rec.rec_type)}
                              </Badge>
                            </td>
                            <td>
                              <div className="flex items-center gap-1.5">
                                {getRiskIcon(rec.risk_level)}
                                <Badge variant={rec.risk_level} size="sm">
                                  {getRiskLabel(rec.risk_level)}
                                </Badge>
                              </div>
                            </td>
                            <td className="font-mono text-xs whitespace-nowrap">
                              {formatBytes(rec.size)}
                            </td>
                            <td className="font-mono text-xs font-medium text-[var(--color-primary)] whitespace-nowrap">
                              {formatBytes(rec.estimated_reclaimable)}
                            </td>
                            <td className="text-xs text-[var(--color-text-secondary)] max-w-[200px] truncate" title={rec.reason}>
                              {rec.reason}
                            </td>
                            <td className="text-right">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setPreviewRec(rec)}
                                aria-label={`Preview ${rec.name}`}
                                icon={<Eye className="w-3.5 h-3.5" />}
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </Card>

              {/* Detailed File Preview Drawer */}
              {previewRec && (
                <Card padding="sm" className="h-fit">
                  <CardHeader className="mb-3 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <CardTitle className="truncate">{previewRec.name}</CardTitle>
                      <CardDescription>{formatRecType(previewRec.rec_type)}</CardDescription>
                    </div>
                    <Button variant="ghost" size="sm" onClick={() => setPreviewRec(null)}>
                      Close
                    </Button>
                  </CardHeader>
                  <CardContent className="space-y-3 text-xs">
                    <div className="flex items-center gap-2">
                      {getRiskIcon(previewRec.risk_level)}
                      <Badge variant={previewRec.risk_level} size="sm">
                        {getRiskLabel(previewRec.risk_level)}
                      </Badge>
                      <Badge variant={previewRec.is_eligible ? 'blue' : 'red'} size="sm">
                        {previewRec.is_eligible ? 'Eligible' : 'Protected / Advisory'}
                      </Badge>
                    </div>

                    <div className="space-y-1.5">
                      <div className="text-[var(--color-text-muted)] font-medium">Path</div>
                      <div className="p-2 rounded bg-[var(--color-surface-subtle)] border border-[var(--color-border)] font-mono break-all">
                        {previewRec.path}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div className="p-2 rounded bg-[var(--color-surface-subtle)] border border-[var(--color-border)]">
                        <div className="text-[var(--color-text-muted)]">File Size</div>
                        <div className="font-mono font-semibold text-[var(--color-text-primary)] mt-0.5">
                          {formatBytes(previewRec.size)}
                        </div>
                      </div>
                      <div className="p-2 rounded bg-[var(--color-surface-subtle)] border border-[var(--color-border)]">
                        <div className="text-[var(--color-text-muted)]">Reclaimable</div>
                        <div className="font-mono font-semibold text-[var(--color-primary)] mt-0.5">
                          {formatBytes(previewRec.estimated_reclaimable)}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="text-[var(--color-text-muted)] font-medium">Evidence</div>
                      <p className="text-[var(--color-text-primary)]">{previewRec.reason}</p>
                      <p className="text-[var(--color-text-secondary)]">{previewRec.description}</p>
                    </div>

                    <div className="pt-2 border-t border-[var(--color-border)] flex gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        className="w-full"
                        onClick={() => void revealItemInDir(previewRec.path)}
                        icon={<FolderOpen className="w-3.5 h-3.5" />}
                      >
                        Open Containing Folder
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>
          )}
        </>
      )}

      {activeTab === 'quarantine' && (
        <Card padding="none">
          <div className="sp-card-header flex items-center justify-between">
            <div>
              <CardTitle>Quarantined Files</CardTitle>
              <CardDescription>
                Restore quarantined items back to their original folder safely
              </CardDescription>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={loadQuarantine}
              disabled={quarantineLoading}
              icon={<RefreshCw className="w-3.5 h-3.5" />}
            >
              Refresh
            </Button>
          </div>
          {quarantineLoading ? (
            <LoadingState message="Loading quarantine records…" />
          ) : quarantineRecords.length === 0 ? (
            <EmptyState
              title="Quarantine is empty"
              description="Files moved to Quarantine appear here and can be restored anytime."
              icon={<Download className="sp-empty-icon" />}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="sp-table">
                <thead>
                  <tr>
                    <th>File</th>
                    <th>Size</th>
                    <th>Quarantined</th>
                    <th>Original Path</th>
                    <th className="text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {quarantineRecords.map((rec) => (
                    <tr key={rec.id}>
                      <td className="font-mono text-xs font-medium">{rec.name}</td>
                      <td className="font-mono text-xs">{formatBytes(rec.size)}</td>
                      <td className="text-xs text-[var(--color-text-secondary)]">
                        {formatDateTime(rec.deleted_at)}
                      </td>
                      <td className="font-mono text-xs text-[var(--color-text-muted)] truncate max-w-[280px]" title={rec.original_path}>
                        {rec.original_path}
                      </td>
                      <td className="text-right">
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={restoringId === rec.id}
                          onClick={() => setRestoreTarget(rec)}
                          icon={<RotateCcw className="w-3.5 h-3.5" />}
                        >
                          {restoringId === rec.id ? 'Restoring…' : 'Restore'}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      <ConfirmationDialog
        open={showConfirm}
        title="Confirm Cleanup"
        description={
          <>
            Are you sure you want to{' '}
            {pendingMethod === 'recycle_bin' ? 'move to Recycle Bin' : 'move to Quarantine'}{' '}
            {selectedItems.length} selected items ({formatBytes(selectedReclaimable)} reclaimable)?
          </>
        }
        onConfirm={() => void confirmCleanup(pendingMethod)}
        onCancel={() => setShowConfirm(false)}
        confirmLabel={
          pendingMethod === 'recycle_bin'
            ? 'Confirm Move to Recycle Bin'
            : 'Confirm Move to Quarantine'
        }
        variant="danger"
        confirmLoading={cleaning}
      />

      <ConfirmationDialog
        open={Boolean(restoreTarget)}
        title="Restore from Quarantine"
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
        confirmLabel="Restore File"
        variant="primary"
      />

      {cleanupResult && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <Card className="w-full max-w-md shadow-lg">
            <CardHeader className="mb-3">
              <CardTitle className="flex items-center gap-2">
                {cleanupResult.status === 'completed' ? (
                  <CheckCircle2 className="w-4 h-4 text-[var(--color-success)]" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-[var(--color-warning)]" />
                )}
                Cleanup {cleanupResult.status === 'completed' ? 'Completed' : 'Finished with Issues'}
              </CardTitle>
              <CardDescription>
                {cleanupResult.succeeded_count} succeeded, {cleanupResult.failed_count} failed
              </CardDescription>
            </CardHeader>
            <CardContent className="flex justify-end">
              <Button variant="primary" size="sm" onClick={() => setCleanupResult(null)}>
                Close
              </Button>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
