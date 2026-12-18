import { HTMLAttributes } from 'react';

interface StatusBadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant: 'green' | 'yellow' | 'red' | 'blue' | 'gray' | 'default';
  size?: 'sm' | 'md';
}

export function StatusBadge({
  variant = 'default',
  size = 'md',
  className = '',
  ...props
}: StatusBadgeProps) {
  const variantClasses: Record<string, string> = {
    default: 'sp-badge sp-badge-gray',
    green: 'sp-badge sp-badge-green',
    yellow: 'sp-badge sp-badge-yellow',
    red: 'sp-badge sp-badge-red',
    blue: 'sp-badge sp-badge-blue',
    gray: 'sp-badge sp-badge-gray',
  };

  const sizeClasses: Record<string, string> = {
    sm: 'px-2 py-0.5 text-xs',
    md: 'px-2.5 py-0.5 text-xs',
  };

  return (
    <span
      className={`sp-badge ${variantClasses[variant]} ${sizeClasses[size]} ${className}`}
      {...props}
    />
  );
}
