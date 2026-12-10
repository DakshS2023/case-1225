import { Component, type ReactNode } from 'react';

/** Never leave a guest staring at a blank screen mid-party. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="grid-bg flex min-h-[100dvh] flex-col items-center justify-center gap-4 px-6 text-center">
        <div className="label text-amber">Signal lost</div>
        <div className="font-display text-2xl font-bold">The connection was interrupted.</div>
        <p className="max-w-xs text-sm text-steel">Your progress is safe on the server.</p>
        <button onClick={() => location.reload()} className="mt-2 h-12 rounded-lg bg-signal px-6 font-semibold text-ink">
          Reconnect
        </button>
      </div>
    );
  }
}
