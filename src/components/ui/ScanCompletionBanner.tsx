import {
  AlertTriangle,
  ArrowRight,
  Ban,
  CheckCircle2,
  Copy,
  FileText,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import type { ScanSession } from '@/types';
import { formatBytes, formatDurationSeconds } from '@/utils/format';

interface ScanCompletionBannerProps {
  session: ScanSession;
  onNavigate: (path: string) => void;
  onRetry?: () => void;
  showAnalyzeLink?: boolean;
}

export function ScanCompletionBanner({
  session,
  onNavigate,
  onRetry,
  showAnalyzeLink = false,
}: ScanCompletionBannerProps) {
  if (session.status === 'running') return null;

  const durationSeconds =
    session.completed_at && session.started_at
      ? Math.max(0, session.completed_at - session.started_at)
      : 0;

  if (session.status === 'completed') {
    return (
      <Card
        padding="sm"
        className="sp-complete-enter border-[var(--color-success)]/40 bg-[var(--color-success-bg)]"
      >
        <CardContent className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <CheckCircle2
              className="w-4 h-4 text-[var(--color-success)] mt-0.5 flex-shrink-0"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <div className="text-[13px] font-semibold text-[var(--color-text-primary)]">
                Scan completed — {session.drive_letters.join(', ')}:
              </div>
              <div className="text-xs text-[var(--color-text-secondary)] font-mono sp-tabular mt-0.5">
                {session.total_files.toLocaleString()} files •{' '}
                {session.total_directories.toLocaleString()} folders •{' '}
                {formatBytes(session.total_size)} • {formatDurationSeconds(durationSeconds)}
                {session.error_count > 0
                  ? ` • ${session.error_count.toLocaleString()} access errors`
                  : ''}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {showAnalyzeLink && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => onNavigate(`/drives?drive=${session.drive_letters[0] || 'C'}`)}
                icon={<ArrowRight className="w-3.5 h-3.5" />}
              >
                View Analysis
              </Button>
            )}
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onNavigate('/duplicates')}
              icon={<Copy className="w-3.5 h-3.5" />}
            >
              Duplicates
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onNavigate('/large-files')}
              icon={<FileText className="w-3.5 h-3.5" />}
            >
              Large Files
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onNavigate('/cleanup')}
              icon={<Trash2 className="w-3.5 h-3.5" />}
            >
              Smart Cleanup
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (session.status === 'cancelled') {
    return (
      <Card
        padding="sm"
        className="sp-complete-enter border-[var(--color-warning)]/40 bg-[var(--color-warning-bg)]"
        role="status"
      >
        <CardContent className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <Ban
              className="w-4 h-4 text-[var(--color-warning)] mt-0.5 flex-shrink-0"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <div className="text-[13px] font-semibold text-[var(--color-text-primary)]">
                Scan cancelled
              </div>
              <div className="text-xs text-[var(--color-text-secondary)] font-mono sp-tabular mt-0.5">
                {session.total_files.toLocaleString()} files •{' '}
                {session.total_directories.toLocaleString()} folders discovered before stopping
                {durationSeconds > 0 ? ` (${formatDurationSeconds(durationSeconds)})` : ''}
              </div>
            </div>
          </div>

          {onRetry && (
            <Button
              variant="secondary"
              size="sm"
              onClick={onRetry}
              icon={<RefreshCw className="w-3.5 h-3.5" />}
            >
              Scan Again
            </Button>
          )}
        </CardContent>
      </Card>
    );
  }

  return (
    <Card
      padding="sm"
      className="sp-complete-enter border-[var(--color-error)]/40 bg-[var(--color-error-bg)]"
      role="alert"
    >
      <CardContent className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <AlertTriangle
            className="w-4 h-4 text-[var(--color-error)] mt-0.5 flex-shrink-0"
            aria-hidden="true"
          />
          <div className="min-w-0">
            <div className="text-[13px] font-semibold text-[var(--color-text-primary)]">
              Scan failed
            </div>
            <div className="text-xs text-[var(--color-text-secondary)] mt-0.5">
              The previous scan encountered an error. You can safely retry below.
            </div>
          </div>
        </div>

        {onRetry && (
          <Button
            variant="secondary"
            size="sm"
            onClick={onRetry}
            icon={<RefreshCw className="w-3.5 h-3.5" />}
          >
            Retry Scan
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
