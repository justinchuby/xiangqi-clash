/**
 * FlagConfirmDialog — confirmation modal before flagging a motto.
 *
 * SC #49: Flag action requires confirmation to prevent accidental flags.
 * Flagging is a moderation action (3 flags = hidden) so it needs to feel weighty.
 */

export interface FlagConfirmDialogProps {
  isOpen: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function FlagConfirmDialog({ isOpen, onConfirm, onCancel }: FlagConfirmDialogProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 bg-black/50 flex items-center justify-center z-50"
      data-testid="flag-confirm-dialog"
      onClick={onCancel}
    >
      <div
        className="bg-[var(--bg-secondary)] rounded-lg p-6 max-w-sm mx-4 border border-[var(--border-subtle)]"
        onClick={(e) => e.stopPropagation()}
      >
        <p className="text-sm text-[var(--text-primary)] mb-2 font-medium">
          Flag this motto?
        </p>
        <p className="text-xs text-[var(--text-tertiary)] mb-4">
          This helps keep the gallery clean. Mottos with multiple flags are reviewed.
        </p>
        <div className="flex gap-3 justify-end">
          <button
            onClick={onCancel}
            className="px-4 py-2 rounded-lg text-sm text-[var(--text-secondary)] cursor-pointer hover:bg-[var(--bg-tertiary)]"
            data-testid="flag-cancel"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            className="px-4 py-2 rounded-lg text-sm bg-[#FBBF24] text-black font-medium cursor-pointer hover:opacity-90"
            data-testid="flag-confirm"
          >
            Flag
          </button>
        </div>
      </div>
    </div>
  );
}
