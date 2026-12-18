import { HTMLAttributes, ReactNode } from 'react';

interface MetricCardProps extends HTMLAttributes<HTMLDivElement> {
  label: string;
  value: string | number;
  icon?: ReactNode;
  variant?: 'default' | 'primary' | 'success' | 'warning' | 'error';
}

export function MetricCard({ label, value, icon, variant = 'default', className = '', ...props }: MetricCardProps) {
  const variantColors: Record<string, string> = {
    default: 'text-surface-900 dark:text-surface-100 bg-primary-100 dark:bg-primary-900/30 border-primary-100 dark:border-primary-800',
    primary: 'text-primary-600 dark:text-primary-400 bg-primary-100 dark:bg-primary-900/30 border-primary-100 dark:border-primary-800',
    success: 'text-success-600 dark:text-success-400 bg-success-bg dark:bg-success-bg/10 border-success-bg/20 dark:border-success-bg/30',
    warning: 'text-warning-600 dark:text-warning-400 bg-warning-bg dark:bg-warning-bg/10 border-warning-bg/20 dark:border-warning-bg/30',
    error: 'text-error-600 dark:text-error-400 bg-error-bg dark:bg-error-bg/10 border-error-bg/20 dark:border-error-bg/30',
  };

  return (
    <div className={`sp-metric-card ${variantColors[variant]} ${className}`} {...props}>
      <div className="flex items-center justify-between">
        <div>
          <p className="sp-metric-label">{label}</p>
          <p className="sp-metric-value">{value}</p>
        </div>
        {icon && (
          <div className="sp-metric-icon bg-surface-100 dark:bg-surface-800 border border-surface-200 dark:border-surface-700">
            {icon}
          </div>
        )}
      </div>
    </div>
  );
}
