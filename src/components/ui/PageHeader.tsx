import { HTMLAttributes, ReactNode } from 'react';

interface PageHeaderProps extends HTMLAttributes<HTMLDivElement> {
  title: string;
  description?: string | ReactNode;
  breadcrumb?: string;
  action?: ReactNode;
}

export function PageHeader({
  title,
  description,
  breadcrumb,
  action,
  className = '',
  ...props
}: PageHeaderProps) {
  return (
    <div className={`mb-4 flex flex-wrap items-center justify-between gap-3 ${className}`} {...props}>
      <div className="min-w-0">
        {breadcrumb && (
          <div className="text-xs font-medium text-[var(--color-text-muted)] mb-0.5">
            {breadcrumb}
          </div>
        )}
        <h2 className="text-[22px] leading-tight font-semibold tracking-tight text-[var(--color-text-primary)]">
          {title}
        </h2>
        {description && (
          <div className="text-[13px] text-[var(--color-text-secondary)] mt-0.5">
            {description}
          </div>
        )}
      </div>
      {action && <div className="flex flex-wrap items-center gap-2 max-w-full min-w-0">{action}</div>}
    </div>
  );
}
