import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

const RUN_STORAGE_KEY = 'mistrial_deal_run_v1';

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  override state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Mistrial Deal caught render error:', error, info);
  }

  private handleClearSaveAndReload = (): void => {
    try {
      window.localStorage.removeItem(RUN_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
    window.location.reload();
  };

  private handleReload = (): void => {
    window.location.reload();
  };

  override render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="run-screen" role="alert">
        <div className="run-container run-container--narrow">
          <main className="run-main verdict-sheet">
            <div className="verdict-stamp verdict-stamp--lost">
              <span>MISTRIAL!</span>
            </div>
            <h1 className="verdict-title">Unexpected Courtroom Error</h1>
            <p className="verdict-sub">
              The active case file hit an error. Your Career Record is safe — you can reload or
              clear only the active save to restart cleanly.
            </p>
            <div className="detail-actions">
              <button type="button" className="btn btn--primary" onClick={this.handleClearSaveAndReload}>
                Clear Active Save &amp; Restart
              </button>
              <button type="button" className="btn" onClick={this.handleReload}>
                Reload Page
              </button>
            </div>
          </main>
        </div>
      </div>
    );
  }
}
