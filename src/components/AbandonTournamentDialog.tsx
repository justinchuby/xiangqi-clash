/**
 * AbandonTournamentDialog — confirmation before quitting a tournament.
 *
 * SC #43: Cancel requires confirmation to prevent accidental loss of progress.
 * Same pattern as FlagConfirmDialog (Phase 13).
 */

export interface AbandonTournamentDialogProps {
  isOpen: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function AbandonTournamentDialog({ isOpen, onConfirm, onCancel }: AbandonTournamentDialogProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 bg-black/50 flex items-center justify-center z-50"
      data-testid="abandon-tournament-dialog"
      onClick={onCancel}
    >
      <div
        className="bg-[var(--bg-secondary)] rounded-lg p-6 max-w-sm mx-4 border border-[var(--border-subtle)]"
        onClick={(e) => e.stopPropagation()}
      >
        <p className="text-sm text-[var(--text-primary)] mb-2 font-medium">
          Quit tournament?
        </p>
        <p className="text-xs text-[var(--text-tertiary)] mb-4">
          All progress will be lost. This cannot be undone.
        </p>
        <div className="flex gap-3 justify-end">
          <button
            onClick={onCancel}
            className="px-4 py-2 rounded-lg text-sm text-[var(--text-secondary)] cursor-pointer hover:bg-[var(--bg-tertiary)]"
            data-testid="abandon-cancel"
          >
            Keep Playing
          </button>
          <button
            onClick={onConfirm}
            className="px-4 py-2 rounded-lg text-sm bg-[#F87171] text-white font-medium cursor-pointer hover:opacity-90"
            data-testid="abandon-confirm"
          >
            Quit
          </button>
        </div>
      </div>
    </div>
  );
}
