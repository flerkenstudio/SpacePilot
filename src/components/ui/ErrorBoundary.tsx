import { Component, ErrorInfo, ReactNode } from 'react';
import { useStore } from '@/store';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error('[SpacePilot] Uncaught UI error:', error, errorInfo.componentStack);
    try {
      useStore.getState().setLastError(`UI error: ${error.message}`);
    } catch {
      // Ignore if the store is not yet ready
    }
  }

  reset = (): void => {
    this.setState({ hasError: false, error: null });
    try {
      useStore.getState().setLastError(null);
    } catch {
      // Ignore cleanup errors
    }
  };

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="sp-error-state"
          aria-live="polite"
        >
          <h2 className="sp-error-title">Something went wrong</h2>
          <p className="sp-error-description">
            {this.state.error?.message ?? 'An unexpected error occurred.'}
          </p>
          <button
            type="button"
            onClick={() => {
              this.reset();
              window.location.reload();
            }}
            className="sp-btn sp-btn-primary"
            aria-label="Reload application"
          >
            Reload application
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
