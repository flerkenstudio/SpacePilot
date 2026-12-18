import { HTMLAttributes } from 'react';

interface LoadingStateProps extends HTMLAttributes<HTMLDivElement> {
  message?: string;
  className?: string;
}

export function LoadingState({ message = 'Loading…', className = '', ...props }: LoadingStateProps) {
  return (
    <div
      className={`flex flex-col items-center justify-center py-12 gap-3 ${className}`}
      {...props}
    >
      <div className="animate-spin rounded-full h-8 w-8 border-4 border-primary-600 border-t-transparent" />
      <p className="text-surface-500 dark:text-surface-400 text-sm">{message}</p>
    </div>
  );
}
