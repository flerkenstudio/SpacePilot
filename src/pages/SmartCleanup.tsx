import { useEffect, useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Trash2,
  Shield,
  AlertTriangle,
  CheckCircle,
  Info,
  Download,
  RefreshCw,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { recommendationsApi, cleanerApi } from '@/services/api';
import { useStore } from '@/store';
import type { CleanupOperation } from '@/types';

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

  const [loading, setLoading] = useState(false);
  const [cleaning, setCleaning] = useState(false);
  const [cleanupResult, setCleanupResult] = useState<CleanupOperation | null>(null);
  const [showConfirm, setShowConfirm] = useState(false);
  const [pendingMethod, setPendingMethod] = useState<'recycle_bin' | 'quarantine'>('recycle_bin');
  const [filterRisk, setFilterRisk] = useState<'all' | 'green' | 'yellow' | 'red'>('all');
  const [filterType, setFilterType] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'size' | 'risk' | 'name'>('risk');

  const riskLevels = ['green', 'yellow', 'red'] as const;

  useEffect(() => {
    if (current_session && recommendations.length === 0) {
      loadRecommendations();
    }
  }, [current_session]);

  const loadRecommendations = async () => {
    if (!current_session) return;

    setLoading(true);
    try {
      const recs = await recommendationsApi.getRecommendations(current_session.id!);
      setRecommendations(recs);
    } catch (error) {
      setLastError(`Failed to load recommendations: ${error}`);
    } finally {
      setLoading(false);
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
    const selectedRecs = recommendations.filter((r) => selected_recommendations.has(r.id!));
    const fileRequests = selectedRecs.map((r) => ({ path: r.path, rec_type: r.rec_type }));

    setCleaning(true);
    setShowConfirm(false);

    try {
      const result = await cleanerApi.cleanupFiles(current_session!.id!, fileRequests, method);
      setCleanupResult(result);
      clearRecommendationSelection();
      loadRecommendations();
    } catch (error) {
      setLastError(`Cleanup failed: ${error}`);
    } finally {
      setCleaning(false);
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
          return (riskOrder[a.risk_level] || 3) - (riskOrder[b.risk_level] || 3);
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
        return <CheckCircle className="w-4 h-4 text-success-600" />;
      case 'yellow':
        return <AlertTriangle className="w-4 h-4 text-warning-600" />;
      case 'red':
        return <Shield className="w-4 h-4 text-error-600" />;
      default:
        return <Info className="w-4 h-4 text-primary-600" />;
    }
  };

  const getRiskLabel = (level: string) => {
    switch (level) {
      case 'green': return 'Safe';
      case 'yellow': return 'Review';
      case 'red': return 'Protected';
      default: return 'Unknown';
    }
  };

  const formatBytes = (bytes: number): string => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const formatRecType = (type: string) => {
    return type
      .split('_')
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  };

  if (!current_session) {
    return (
      <div className="flex flex-col items-center justify-center h-full p-8 text-center">
        <Shield className="w-16 h-16 text-surface-300 dark:text-surface-600 mb-4" />
        <h2 className="text-xl font-semibold text-surface-900 dark:text-surface-100 mb-2">
          No Active Scan
        </h2>
        <p className="text-surface-500 dark:text-surface-400 mb-6">
          Complete a drive scan to see cleanup recommendations
        </p>
        <Button onClick={() => navigate('/')} icon={<RefreshCw className="w-4 h-4" />}>
          Back to Dashboard
        </Button>
      </div>
    );
  }

  return (
    <div className="smart-cleanup space-y-6">
      <div className="sp-page-header">
        <h1 className="sp-page-title">Smart Cleanup</h1>
        <p className="sp-page-description">
          {recommendations.length} recommendations • {formatBytes(
            recommendations.reduce((sum, r) => sum + r.estimated_reclaimable, 0)
          )} potentially recoverable
        </p>
      </div>

      <div className="sp-grid-6">
        <Card className="text-center p-4">
          <CardContent className="py-2">
            <div className="text-2xl font-bold text-success-600 dark:text-success-400">
              {riskCounts.green || 0}
            </div>
            <div className="text-xs text-surface-500 dark:text-surface-400">Safe</div>
          </CardContent>
        </Card>
        <Card className="text-center p-4">
          <CardContent className="py-2">
            <div className="text-2xl font-bold text-warning-600 dark:text-warning-400">
              {riskCounts.yellow || 0}
            </div>
            <div className="text-xs text-surface-500 dark:text-surface-400">Review</div>
          </CardContent>
        </Card>
        <Card className="text-center p-4">
          <CardContent className="py-2">
            <div className="text-2xl font-bold text-error-600 dark:text-error-400">
              {riskCounts.red || 0}
            </div>
            <div className="text-xs text-surface-500 dark:text-surface-400">Protected</div>
          </CardContent>
        </Card>
        <Card className="text-center p-4">
          <CardContent className="py-2">
            <div className="text-2xl font-bold text-surface-900 dark:text-surface-100">
              {recommendations.length}
            </div>
            <div className="text-xs text-surface-500 dark:text-surface-400">Total</div>
          </CardContent>
        </Card>
        <Card className="text-center p-4">
          <CardContent className="py-2">
            <div className="text-2xl font-bold text-primary-600 dark:text-primary-400">
              {formatBytes(selectedReclaimable)}
            </div>
            <div className="text-xs text-surface-500 dark:text-surface-400">Selected</div>
          </CardContent>
        </Card>
        <Card className="text-center p-4">
          <CardContent className="py-2">
            <div className="text-2xl font-bold text-surface-900 dark:text-surface-100">
              {selectedItems.length}
            </div>
            <div className="text-xs text-surface-500 dark:text-surface-400">Items</div>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-wrap gap-2 mb-4">
        <div className="flex gap-1 bg-surface-100 dark:bg-surface-800 rounded-lg p-1">
          {['all', ...riskLevels].map((level) => (
            <button
              key={level}
              onClick={() => setFilterRisk(level as any)}
              className={`px-3 py-1.5 text-sm rounded-md transition-colors ${
                filterRisk === level
                  ? 'bg-primary-600 text-white'
                  : 'text-surface-600 dark:text-surface-400 hover:bg-surface-200 dark:hover:bg-surface-700'
              }`}
            >
              {level === 'all' ? 'All' : getRiskLabel(level)}
            </button>
          ))}
        </div>

        <select
          value={filterType}
          onChange={(e) => setFilterType(e.target.value)}
          className="sp-select"
        >
          <option value="all">All Types</option>
          {types.map((type) => (
            <option key={type} value={type}>
              {formatRecType(type)}
            </option>
          ))}
        </select>

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as any)}
          className="sp-select"
        >
          <option value="risk">Sort by Risk</option>
          <option value="size">Sort by Size</option>
          <option value="name">Sort by Name</option>
        </select>
      </div>

      {loading ? (
        <Card>
          <CardContent className="py-12 text-center">
            <div className="animate-spin rounded-full h-8 w-8 border-4 border-primary-600 border-t-transparent mx-auto mb-4" />
            <p className="text-surface-500 dark:text-surface-400">Loading recommendations…</p>
          </CardContent>
        </Card>
      ) : filteredRecommendations.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <Shield className="w-12 h-12 text-surface-300 dark:text-surface-600 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-surface-900 dark:text-surface-100 mb-2">
              No recommendations match your filters
            </h3>
            <p className="text-surface-500 dark:text-surface-400">
              Try adjusting your filter settings
            </p>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <CardTitle>Recommendations</CardTitle>
              <CardDescription>{filteredRecommendations.length} items</CardDescription>
            </div>
            <div className="flex gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => selectAllRecommendations('green')}
                disabled={riskCounts.green === 0}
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
          </CardHeader>
          <CardContent className="p-0 sp-card-content">
            <div className="overflow-x-auto">
              <table className="sp-table">
                <thead>
                  <tr>
                    <th className="sp-table-th w-12 text-center">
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
                        className="w-4 h-4 rounded border border-surface-300 text-primary-600 focus:ring-primary-500 disabled:opacity-50"
                      />
                    </th>
                    <th className="sp-table-th">File</th>
                    <th className="sp-table-th">Type</th>
                    <th className="sp-table-th">Risk</th>
                    <th className="sp-table-th">Size</th>
                    <th className="sp-table-th">Reclaimable</th>
                    <th className="sp-table-th">Reason</th>
                    <th className="sp-table-th">Path</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRecommendations.map((rec) => {
                    const isSelected =
                      rec.id !== undefined && selected_recommendations.has(rec.id);
                    return (
                      <tr
                        key={rec.id}
                        className={`sp-table-row ${isSelected ? 'bg-primary-50 dark:bg-primary-900/20' : ''}`}
                      >
                        <td className="sp-table-cell text-center">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => rec.id && toggleRecommendation(rec.id)}
                            disabled={!rec.is_eligible}
                            className="w-4 h-4 rounded border border-surface-300 text-primary-600 focus:ring-primary-500 disabled:opacity-50"
                          />
                        </td>
                        <td className="sp-table-cell">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-sm truncate max-w-[200px]">
                              {rec.name}
                            </span>
                            {!rec.is_eligible && (
                              <span title="Protected — cannot be cleaned">
                                <Shield className="w-4 h-4 text-error-500" />
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="sp-table-cell">
                          <Badge variant="gray" className="text-xs">
                            {formatRecType(rec.rec_type)}
                          </Badge>
                        </td>
                        <td className="sp-table-cell">
                          <div className="flex items-center gap-2">
                            {getRiskIcon(rec.risk_level)}
                            <Badge variant={rec.risk_level as any} className="text-xs">
                              {getRiskLabel(rec.risk_level)}
                            </Badge>
                          </div>
                        </td>
                        <td className="sp-table-cell font-mono text-sm">
                          {formatBytes(rec.size)}
                        </td>
                        <td className="sp-table-cell font-mono text-sm font-medium text-primary-600 dark:text-primary-400">
                          {formatBytes(rec.estimated_reclaimable)}
                        </td>
                        <td className="sp-table-cell text-sm text-surface-600 dark:text-surface-400 max-w-[200px] truncate" title={rec.reason}>
                          {rec.reason}
                        </td>
                        <td className="sp-table-cell text-sm text-surface-500 dark:text-surface-400 font-mono truncate max-w-[200px]" title={rec.path}>
                          {rec.path}
                        </td>
                      </tr>
                    )}
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {selectedItems.length > 0 && (
        <div className="fixed bottom-4 left-4 right-4 md:left-auto md:right-4 md:w-96 z-50">
          <Card className="shadow-lg border-primary-200 dark:border-primary-800">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Trash2 className="w-5 h-5 text-primary-600 dark:text-primary-400" />
                Cleanup Selected
              </CardTitle>
              <CardDescription>
                {selectedItems.length} items • {formatBytes(selectedSize)} total • {formatBytes(selectedReclaimable)} reclaimable
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Button
                onClick={() => requestCleanup('recycle_bin')}
                disabled={cleaning}
                className="sp-btn sp-btn-primary sp-btn-full justify-start gap-2"
                icon={<Trash2 className="w-4 h-4" />}
              >
                {cleaning ? 'Cleaning…' : 'Move to Recycle Bin (Recommended)'}
              </Button>
              <Button
                variant="secondary"
                onClick={() => requestCleanup('quarantine')}
                disabled={cleaning}
                className="sp-btn sp-btn-secondary sp-btn-full justify-start gap-2"
                icon={<Download className="w-4 h-4" />}
              >
                Move to Quarantine
              </Button>
              <Button
                variant="ghost"
                onClick={clearRecommendationSelection}
                className="sp-btn sp-btn-ghost sp-btn-full justify-center"
              >
                Cancel
              </Button>
            </CardContent>
          </Card>
        </div>
      )}

      {showConfirm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" role="dialog" aria-modal="true" aria-labelledby="confirm-cleanup-title">
          <Card className="w-full max-w-md">
            <CardHeader>
              <CardTitle id="confirm-cleanup-title">Confirm Cleanup</CardTitle>
              <CardDescription>
                Are you sure you want to{' '}
                {pendingMethod === 'recycle_bin' ? 'move to Recycle Bin' : 'move to Quarantine'}
                {selectedItems.length} selected items ({formatBytes(selectedReclaimable)} reclaimable)?
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Button
                onClick={() => confirmCleanup(pendingMethod)}
                disabled={cleaning}
                className="sp-btn sp-btn-primary sp-btn-full"
                icon={
                  pendingMethod === 'recycle_bin'
                    ? <Trash2 className="w-4 h-4" />
                    : <Download className="w-4 h-4" />
                }
              >
                {pendingMethod === 'recycle_bin'
                  ? 'Confirm Move to Recycle Bin'
                  : 'Confirm Move to Quarantine'}
              </Button>
              <Button
                variant="ghost"
                onClick={() => setShowConfirm(false)}
                className="sp-btn sp-btn-ghost sp-btn-full"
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
                  <CheckCircle className="w-5 h-5 text-success-600" />
                ) : (
                  <AlertTriangle className="w-5 h-5 text-warning-600" />
                )}
                Cleanup{' '}
                {cleanupResult.status === 'completed' ? 'Completed' : 'Finished with Issues'}
              </CardTitle>
              <CardDescription>
                {cleanupResult.succeeded_count} succeeded, {cleanupResult.failed_count} failed
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Button
                onClick={() => setCleanupResult(null)}
                className="sp-btn sp-btn-ghost sp-btn-full"
              >
                Close
              </Button>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
