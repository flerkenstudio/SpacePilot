import { HTMLAttributes } from 'react';
import { AlertTriangle } from 'lucide-react';

interface EmptyStateProps extends HTMLAttributes<HTMLDivElement> {
  title: string;
  description?: string;
  icon?: JSX.Element;
  action?: JSX.Element;
}

export function EmptyState({ title, description, icon, action, className = '', ...props }: EmptyStateProps) {
  return (
    <div className={`sp-empty-state ${className}`} {...props}>
      {icon ?? <AlertTriangle className="sp-empty-icon" />}
      <h3 className="sp-empty-title">{title}</h3>
      {description && <p className="sp-empty-description">{description}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}
