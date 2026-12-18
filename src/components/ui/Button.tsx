import { forwardRef, ButtonHTMLAttributes } from 'react';
import { Loader2 } from 'lucide-react';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  icon?: React.ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className = '', variant = 'primary', size = 'md', loading = false, icon, children, disabled, ...props }, ref) => {
    const variantClasses = {
      primary: 'sp-btn sp-btn-primary',
      secondary: 'sp-btn sp-btn-secondary',
      danger: 'sp-btn sp-btn-danger',
      ghost: 'sp-btn sp-btn-ghost',
    };

    const sizeClasses = {
      sm: 'sp-btn-sm',
      md: '',
      lg: 'sp-btn-lg',
    };

    return (
      <button
        ref={ref}
        className={`${variantClasses[variant]} ${sizeClasses[size]} ${className}`}
        disabled={disabled || loading}
        {...props}
      >
        {loading ? (
          <Loader2 className="w-4 h-4 animate-spin flex-shrink-0" data-testid="spinner" />
        ) : icon ? (
          <span className="inline-flex flex-shrink-0">{icon}</span>
        ) : null}
        {children}
      </button>
    );
  }
);

Button.displayName = 'Button';
