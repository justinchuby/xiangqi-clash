/**
 * Error state for invalid/corrupted replay URLs.
 *
 * Designer spec: centered, minimal. No retry button (corrupted data won't fix itself).
 */

interface ReplayErrorProps {
  onBack: () => void;
}

export function ReplayError({ onBack }: ReplayErrorProps) {
  return (
    <div
      className="flex flex-col items-center justify-center min-h-[60vh] gap-4"
      data-testid="replay-error"
    >
      <span className="text-4xl">❌</span>
      <h2 className="text-lg text-[var(--text-primary)]">
        Replay data is invalid
      </h2>
      <p className="text-sm text-[var(--text-tertiary)]">
        or corrupted.
      </p>
      <button
        className="px-4 py-2 rounded-lg text-sm bg-[var(--bg-secondary)] text-[var(--text-secondary)] border border-[var(--border-subtle)] hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)] cursor-pointer"
        onClick={onBack}
        data-testid="replay-error-back"
      >
        ← Back to Game
      </button>
    </div>
  );
}
