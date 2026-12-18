import { HTMLAttributes, ReactNode } from 'react';

interface PageHeaderProps extends HTMLAttributes<HTMLDivElement> {
  title: string;
  description?: string | ReactNode;
  action?: ReactNode;
}

export function PageHeader({ title, description, action, className = '', ...props }: PageHeaderProps) {
  return (
    <div className={`mb-6 flex items-center justify-between ${className}`} {...props}>
      <div>
        <h2 className="text-2xl font-bold text-surface-900 dark:text-surface-100 mb-1">{title}</h2>
        {description && <p className="text-surface-500 dark:text-surface-400">{description}</p>}
      </div>
      {action && <div className="ml-4 flex items-center gap-3">{action}</div>}
    </div>
  );
}
