import { HTMLAttributes } from 'react';

interface LoadingStateProps extends HTMLAttributes<HTMLDivElement> {
  message?: string;
  className?: string;
}

export function LoadingState({ message = 'Loading…', className = '', ...props }: LoadingStateProps) {
  return (
    <div
      className={`flex flex-col items-center justify-center py-8 gap-2.5 ${className}`}
      {...props}
    >
      <div className="animate-spin rounded-full h-6 w-6 border-2 border-[var(--color-primary)] border-t-transparent" />
      <p className="text-[13px] text-[var(--color-text-secondary)]">{message}</p>
    </div>
  );
}
