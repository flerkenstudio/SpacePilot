import { HTMLAttributes, forwardRef, isValidElement } from 'react';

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
      default: 'bg-primary-600',
      success: 'bg-green-600',
      warning: 'bg-yellow-500',
      error: 'bg-red-600',
    };
    
    const sizeClasses = {
      sm: 'h-1',
      md: 'h-2',
      lg: 'h-3',
    };
    
    const trackSizeClasses = {
      sm: 'h-1',
      md: 'h-2',
      lg: 'h-3',
    };
    
    const getAriaLabel = (child: React.ReactNode): string => {
      if (typeof child === 'string' || typeof child === 'number') {
        return String(child);
      }
      if (isValidElement(child)) {
        return getAriaLabel(child.props.children);
      }
      return '';
    };
    
    return (
      <div className={`w-full ${trackSizeClasses[size]} rounded-full bg-surface-200 dark:bg-surface-700 overflow-hidden ${className}`} ref={ref} {...props}>
        <div
          className={`${variantClasses[variant]} ${sizeClasses[size]} rounded-full transition-all duration-300 ease-out`}
          style={{ width: `${percentage}%` }}
          role="progressbar"
          aria-valuenow={clampedValue}
          aria-valuemin={0}
          aria-valuemax={max}
          aria-label={getAriaLabel(children)}
        />
        {showLabel && (
          <div className="flex justify-between text-xs text-surface-500 dark:text-surface-400 mt-1">
            <span>{children || `${Math.round(percentage)}%`}</span>
            <span>{clampedValue}/{max}</span>
          </div>
        )}
      </div>
    );
  }
);

Progress.displayName = 'Progress';