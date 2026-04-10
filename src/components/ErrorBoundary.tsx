import React, { Component, ReactNode } from 'react';

interface Props {
  children?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('Uncaught error:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-black text-destructive p-8 font-mono flex flex-col items-center justify-center">
          <div className="max-w-2xl w-full border border-destructive/20 bg-destructive/10 p-6 rounded-2xl">
            <h1 className="text-xl font-bold uppercase tracking-widest mb-4">Critical System Error</h1>
            <p className="text-sm opacity-80 mb-6">A fatal exception occurred in the UI render cycle.</p>
            <pre className="bg-black/50 p-4 rounded-xl text-xs overflow-auto border border-white/5 whitespace-pre-wrap">
              {this.state.error?.toString() || "Unknown rendering error"}
            </pre>
            <button 
              className="mt-6 px-4 py-2 bg-destructive text-white uppercase text-xs tracking-widest font-bold rounded-xl"
              onClick={() => window.location.href = '/dashboard'}
            >
              Reboot Matrix
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
