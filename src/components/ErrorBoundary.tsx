/**
 * Root error boundary — prevents white-screen-of-death.
 *
 * Themed copy per RT/Designer spec: the error state feels intentional,
 * not generic. Logs error details to console for debugging.
 */

import { Component, type ErrorInfo, type ReactNode } from "react";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("[ErrorBoundary] Uncaught error:", error);
    console.error("[ErrorBoundary] Component stack:", info.componentStack);
  }

  handleRestart = (): void => {
    this.setState({ hasError: false, error: null });
  };

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div
          className="fixed inset-0 flex items-center justify-center"
          style={{ background: "var(--bg-primary, #0f0f23)" }}
        >
          <div className="text-center max-w-md px-6">
            <p className="text-4xl mb-4">⚔</p>
            <h1
              className="text-2xl font-bold mb-3"
              style={{ color: "var(--text-primary, #e2e8f0)" }}
            >
              The battle has been disrupted
            </h1>
            <p
              className="text-sm mb-6 leading-relaxed"
              style={{ color: "var(--text-secondary, #94a3b8)" }}
            >
              An unexpected force has interrupted the game.
              Your champions await your command to begin anew.
            </p>
            <button
              onClick={this.handleRestart}
              className="px-6 py-3 rounded-full text-white font-semibold cursor-pointer transition-transform hover:scale-105 active:scale-95"
              style={{
                background:
                  "linear-gradient(135deg, var(--player-red-primary, #ef4444), var(--player-black-primary, #8b5cf6))",
              }}
            >
              ⚔ Restart Battle
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
