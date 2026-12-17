import { HTMLAttributes, forwardRef } from 'react';

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: 'default' | 'green' | 'yellow' | 'red' | 'blue' | 'purple' | 'gray';
  size?: 'sm' | 'md';
}

export const Badge = forwardRef<HTMLSpanElement, BadgeProps>(
  ({ className = '', variant = 'default', size = 'md', children, ...props }, ref) => {
    const variantClasses = {
      default: 'sp-badge sp-badge-gray',
      green: 'sp-badge sp-badge-green',
      yellow: 'sp-badge sp-badge-yellow',
      red: 'sp-badge sp-badge-red',
      blue: 'sp-badge sp-badge-blue',
      purple: 'sp-badge sp-badge-gray',
      gray: 'sp-badge sp-badge-gray',
    };

    const sizeClasses = {
      sm: 'px-2 py-0.5 text-xs',
      md: 'px-2.5 py-0.5 text-xs',
    };

    return (
      <span
        ref={ref}
        className={`${variantClasses[variant]} ${sizeClasses[size]} ${className}`}
        {...props}
      >
        {children}
      </span>
    );
  }
);

Badge.displayName = 'Badge';
