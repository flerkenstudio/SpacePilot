import { HTMLAttributes, ReactNode } from 'react';
import { AlertCircle } from 'lucide-react';

interface ErrorStateProps extends HTMLAttributes<HTMLDivElement> {
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}

export function ErrorState({ title, description, action, className = '', ...props }: ErrorStateProps) {
  return (
    <div className={`sp-error-state ${className}`} {...props}>
      <AlertCircle className="w-10 h-10 text-error-600 dark:text-error-400 mb-3" />
      <h3 className="sp-error-title">{title}</h3>
      {description && <p className="sp-error-description">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
