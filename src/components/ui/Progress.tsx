import { HTMLAttributes, forwardRef } from 'react';

interface ProgressProps extends HTMLAttributes<HTMLDivElement> {
  value: number;
  max?: number;
  showLabel?: boolean;
  labelRight?: string;
  variant?: 'default' | 'success' | 'warning' | 'error';
  size?: 'sm' | 'md' | 'lg';
  indeterminate?: boolean;
  ariaLabel?: string;
}

export const Progress = forwardRef<HTMLDivElement, ProgressProps>(
  (
    {
      className = '',
      value,
      max = 100,
      showLabel = false,
      labelRight,
      variant = 'default',
      size = 'md',
      indeterminate = false,
      ariaLabel,
      children,
      ...props
    },
    ref
  ) => {
    const safeMax = max > 0 ? max : 1;
    const clampedValue = Math.min(Math.max(value, 0), max > 0 ? max : 0);
    const percentage = max > 0 ? Math.min(Math.max((value / safeMax) * 100, 0), 100) : 0;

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
      <div
        className={`sp-progress ${indeterminate ? 'sp-indeterminate-track' : ''} ${sizeClasses[size]} ${showLabel ? 'mb-5' : ''} ${className}`}
        ref={ref}
        {...props}
      >
        {indeterminate ? (
          <div
            className="sp-indeterminate-bar"
            role="progressbar"
            aria-label={ariaLabel || 'Operation in progress'}
            aria-valuetext="In progress — total count unknown"
          />
        ) : (
          <div
            className={`sp-progress-bar ${variantClasses[variant]} ${sizeClasses[size]} transition-all duration-300 ease-out`}
            style={{ width: `${percentage}%` }}
            role="progressbar"
            aria-label={ariaLabel}
            aria-valuenow={clampedValue}
            aria-valuemin={0}
            aria-valuemax={max}
          />
        )}
        {showLabel && (
          <div className="sp-progress-label">
            <span className="truncate">{children || (indeterminate ? 'In progress…' : `${Math.round(percentage)}%`)}</span>
            <span className="font-mono flex-shrink-0">{labelRight ?? (indeterminate ? 'Live' : `${clampedValue}/${max}`)}</span>
          </div>
        )}
      </div>
    );
  }
);

Progress.displayName = 'Progress';
