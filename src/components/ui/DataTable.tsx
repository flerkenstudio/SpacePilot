import { HTMLAttributes, forwardRef } from 'react';

interface DataTableProps extends HTMLAttributes<HTMLTableElement> {
  className?: string;
}

export const DataTable = forwardRef<HTMLTableElement, DataTableProps>(
  ({ className = '', ...props }, ref) => (
    <table
      ref={ref}
      className={`sp-table w-full ${className}`}
      {...props}
    />
  )
);

DataTable.displayName = 'DataTable';

interface DataTableHeadProps extends HTMLAttributes<HTMLTableSectionElement> {
  className?: string;
}

export const DataTableHead = forwardRef<HTMLTableSectionElement, DataTableHeadProps>(
  ({ className = '', ...props }, ref) => (
    <thead ref={ref} className={`bg-surface-100 dark:bg-surface-800 ${className}`} {...props} />
  )
);

DataTableHead.displayName = 'DataTableHead';

interface DataTableRowProps extends HTMLAttributes<HTMLTableRowElement> {
  className?: string;
}

export const DataTableRow = forwardRef<HTMLTableRowElement, DataTableRowProps>(
  ({ className = '', ...props }, ref) => (
    <tr ref={ref} className={`border-b border-surface-200 dark:border-surface-700 hover:bg-surface-50 dark:hover:bg-surface-700 ${className}`} {...props} />
  )
);

DataTableRow.displayName = 'DataTableRow';

interface DataTableHeaderProps extends HTMLAttributes<HTMLTableCellElement> {
  className?: string;
}

export const DataTableHeader = forwardRef<HTMLTableCellElement, DataTableHeaderProps>(
  ({ className = '', ...props }, ref) => (
    <th
      ref={ref}
      className={`font-medium text-surface-500 dark:text-surface-400 text-sm px-4 py-3 text-left ${className}`}
      {...props}
    />
  )
);

DataTableHeader.displayName = 'DataTableHeader';

interface DataTableCellProps extends HTMLAttributes<HTMLTableCellElement> {
  className?: string;
}

export const DataTableCell = forwardRef<HTMLTableCellElement, DataTableCellProps>(
  ({ className = '', ...props }, ref) => (
    <td ref={ref} className={`text-surface-900 dark:text-surface-100 text-sm px-4 py-3 ${className}`} {...props} />
  )
);

DataTableCell.displayName = 'DataTableCell';
