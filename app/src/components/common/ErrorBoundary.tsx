import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw, Home } from 'lucide-react';

interface Props {
  children: ReactNode;
  fallbackTitle?: string;
  onReset?: () => void;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null,
    };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      error,
      errorInfo: null,
    };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error in component tree:', error, errorInfo);
    this.setState({
      error,
      errorInfo,
    });
  }

  handleReset = () => {
    this.setState({
      hasError: false,
      error: null,
      errorInfo: null,
    });
    if (this.props.onReset) {
      this.props.onReset();
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex-1 flex flex-col items-center justify-center min-h-[60vh] p-8 bg-zinc-50 text-zinc-800 font-sans">
          <div className="max-w-md w-full bg-white border border-zinc-200 rounded-xl p-6 shadow-sm text-center">
            <div className="w-12 h-12 bg-amber-50 text-amber-600 rounded-full flex items-center justify-center mx-auto mb-4 border border-amber-200">
              <AlertTriangle className="w-6 h-6" />
            </div>
            
            <h2 className="text-lg font-bold text-zinc-900 mb-2">
              {this.props.fallbackTitle || 'Something went wrong rendering this view'}
            </h2>
            
            <p className="text-xs text-zinc-600 mb-4 leading-relaxed">
              An unexpected render issue occurred. Aegis protected the session state.
            </p>

            {this.state.error && (
              <div className="p-3 bg-zinc-100 rounded text-left font-mono text-[11px] text-zinc-700 overflow-x-auto mb-6 border border-zinc-200">
                {this.state.error.message || String(this.state.error)}
              </div>
            )}

            <div className="flex items-center justify-center gap-3">
              <button
                onClick={this.handleReset}
                className="px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-semibold rounded-lg shadow-sm flex items-center gap-1.5 transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Retry View
              </button>
              <button
                onClick={() => {
                  this.handleReset();
                  window.location.hash = '';
                  window.dispatchEvent(new CustomEvent('aegis-navigate', { detail: 'centre' }));
                }}
                className="px-4 py-2 bg-zinc-100 hover:bg-zinc-200 text-zinc-800 text-xs font-semibold rounded-lg border border-zinc-200 flex items-center gap-1.5 transition-colors"
              >
                <Home className="w-3.5 h-3.5" />
                Return to Centre
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
