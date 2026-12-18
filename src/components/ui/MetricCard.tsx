import { HTMLAttributes, ReactNode } from 'react';

interface MetricCardProps extends HTMLAttributes<HTMLDivElement> {
  label: string;
  value: string | number;
  unit?: string;
  subtext?: string;
  icon?: ReactNode;
  variant?: 'default' | 'primary' | 'success' | 'warning' | 'error';
}

export function MetricCard({
  label,
  value,
  unit,
  subtext,
  icon,
  variant = 'default',
  className = '',
  ...props
}: MetricCardProps) {
  const iconColors: Record<string, string> = {
    default: 'bg-surface-100 dark:bg-surface-800 text-surface-600 dark:text-surface-300 border-surface-200 dark:border-surface-700',
    primary: 'bg-primary-50 dark:bg-primary-900/30 text-primary-600 dark:text-primary-400 border-primary-200/70 dark:border-primary-800/60',
    success: 'bg-success-50 dark:bg-success-900/25 text-success-600 dark:text-success-400 border-success-500/25',
    warning: 'bg-warning-50 dark:bg-warning-900/25 text-warning-600 dark:text-warning-400 border-warning-500/25',
    error: 'bg-error-50 dark:bg-error-900/25 text-error-600 dark:text-error-400 border-error-500/25',
  };

  return (
    <div className={`sp-metric-card ${className}`} {...props}>
      <div className="flex items-start justify-between gap-2">
        <span className="sp-metric-label truncate">{label}</span>
        {icon && (
          <div className={`sp-metric-icon border ${iconColors[variant]}`}>
            {icon}
          </div>
        )}
      </div>
      <div className="flex items-baseline gap-1 min-w-0">
        <span className="sp-metric-value truncate">{value}</span>
        {unit && <span className="sp-metric-unit">{unit}</span>}
      </div>
      {subtext && (
        <div className="text-xs text-[var(--color-text-muted)] truncate">{subtext}</div>
      )}
    </div>
  );
}
