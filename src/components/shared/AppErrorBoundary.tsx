import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { reportClientError } from '../../lib/errorReporter.ts';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class AppErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    errorMessage: '',
  };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    const componentHint = (info.componentStack || '')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 2)
      .join(' > ');

    reportClientError(
      'AUTO_CLIENT',
      `React crash: ${error?.name || 'Error'}: ${error?.message || 'Unknown render failure'}`,
      componentHint || 'AppErrorBoundary',
    );
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen bg-[#020408] text-[#F5F8FC] flex items-center justify-center p-6">
        <div className="w-full max-w-lg rounded-2xl bg-[#020408] border border-[#FF2A5F]/55 p-7 space-y-5 shadow-[0_0_22px_rgba(0,240,255,0.22)]">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-[#FF2A5F]/15 border border-[#FF2A5F]/50 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5 text-[#FF2A5F]" />
            </div>
            <div className="space-y-1">
              <div className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-[#FF2A5F]">
                Automatic Error Recovery
              </div>
              <h1 className="font-display text-xl font-bold text-white">
                Interface Interrupted
              </h1>
              <p className="text-sm text-[#35D9FF]">
                This technical error has been automatically reported to the Administrator Console. Your saved progress is safe on the server.
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-[#020408] border border-white/10 px-4 py-3 font-mono text-xs text-[#FF2A5F] break-words">
            {this.state.errorMessage}
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-xl bg-[#00F0FF] hover:bg-[#35D9FF] text-[#020408] font-display font-bold text-sm inline-flex items-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Reload Session</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}
