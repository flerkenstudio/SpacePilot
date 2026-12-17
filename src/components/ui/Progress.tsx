import { HTMLAttributes, forwardRef } from 'react';

interface ProgressProps extends HTMLAttributes<HTMLDivElement> {
  value: number;
  max?: number;
  showLabel?: boolean;
  variant?: 'default' | 'success' | 'warning' | 'error';
  size?: 'sm' | 'md' | 'lg';
}

export const Progress = forwardRef<HTMLDivElement, ProgressProps>(
  ({ className = '', value, max = 100, showLabel = false, variant = 'default', size = 'md', children, ...props }, ref) => {
    const percentage = Math.min(Math.max((value / max) * 100, 0), 100);
    const clampedValue = Math.min(Math.max(value, 0), max);

    const variantClasses = {
      default: '',
      success: 'sp-progress-bar-success',
      warning: 'sp-progress-bar-warning',
      error: 'sp-progress-bar-error',
    };

    const sizeClasses = {
      sm: 'h-1',
      md: 'h-2',
      lg: 'h-3',
    };

    return (
      <div className={`sp-progress ${sizeClasses[size]} ${className}`} ref={ref} {...props}>
        <div
          className={`sp-progress-bar ${variantClasses[variant]} ${sizeClasses[size]} transition-all duration-300 ease-out`}
          style={{ width: `${percentage}%` }}
          role="progressbar"
          aria-valuenow={clampedValue}
          aria-valuemin={0}
          aria-valuemax={max}
        />
        {showLabel && (
          <div className="sp-progress-label">
            <span>{children || `${Math.round(percentage)}%`}</span>
            <span>{clampedValue}/{max}</span>
          </div>
        )}
      </div>
    );
  }
);

Progress.displayName = 'Progress';
