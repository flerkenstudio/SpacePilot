import { ReactNode } from 'react';
import { Button } from './Button';

interface ConfirmationDialogProps {
  open: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  title: string;
  description?: string | ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'primary' | 'danger' | 'secondary';
  confirmLoading?: boolean;
}

export function ConfirmationDialog({
  open,
  onConfirm,
  onCancel,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'primary',
  confirmLoading = false,
}: ConfirmationDialogProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="w-full max-w-md sp-card sp-card-padded">
        <h2 id="confirm-dialog-title" className="text-xl font-semibold text-surface-900 dark:text-surface-100 mb-2">
          {title}
        </h2>
        {description && (
          <p className="text-surface-500 dark:text-surface-400 text-sm mb-4">{description}</p>
        )}
        <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2 justify-end">
          <Button
            variant="ghost"
            onClick={onCancel}
            disabled={confirmLoading}
          >
            {cancelLabel}
          </Button>
          <Button
            variant={variant}
            onClick={onConfirm}
            loading={confirmLoading}
            className="ml-2"
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
