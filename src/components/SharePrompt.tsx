/**
 * SharePrompt — game-over share prompt with result-aware language.
 *
 * Appears below the game-over overlay when the user's motto
 * hasn't been shared yet. Fire-and-forget POST to /api/gallery.
 */

import { useState, useCallback } from "react";
import type { ArchetypeId } from "../archetypes";
import { GALLERY_API, CLIENT_ID_KEY } from "../data/gallery-types";

export interface SharePromptProps {
  /** The motto text to share */
  motto: string;
  /** Archetype used for this game */
  archetypeId: ArchetypeId;
  /** Game result: "red", "black", or "draw" */
  winner: string;
  /** Which side the user played (for win/loss determination in play mode) */
  userSide?: "red" | "black";
  /** Whether user was playing (vs watching AI-only) */
  isPlayMode: boolean;
  /** Called when motto is successfully shared */
  onShared?: () => void;
  /** Called when user dismisses the prompt */
  onDismiss?: () => void;
}

/** Get result-aware prompt text */
function getPromptText(
  winner: string,
  userSide: string | undefined,
  isPlayMode: boolean,
): string {
  if (!isPlayMode || !userSide) {
    return "📝 Share this motto with the community?";
  }
  if (winner === "draw") {
    return "⚔️ Close battle! Want to share your motto?";
  }
  if (winner === userSide) {
    return "🎉 Your motto led to victory! Share it with the community?";
  }
  return "📝 Great motto, tough game. Share it for others to try?";
}

function getClientId(): string {
  try {
    let id = localStorage.getItem(CLIENT_ID_KEY);
    if (!id) {
      id = crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      localStorage.setItem(CLIENT_ID_KEY, id);
    }
    return id;
  } catch {
    return `anon-${Date.now()}`;
  }
}

export function SharePrompt({
  motto,
  archetypeId,
  winner,
  userSide,
  isPlayMode,
  onShared,
  onDismiss,
}: SharePromptProps) {
  const [status, setStatus] = useState<"idle" | "submitting" | "done" | "error">("idle");

  const handleShare = useCallback(async () => {
    setStatus("submitting");
    try {
      const clientId = getClientId();
      const res = await fetch(GALLERY_API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          text: motto,
          archetype: archetypeId,
          clientId,
        }),
      });
      if (!res.ok) throw new Error("Submit failed");
      setStatus("done");
      onShared?.();
    } catch {
      setStatus("error");
    }
  }, [motto, archetypeId, onShared]);

  if (status === "done") {
    return (
      <div
        className="mt-3 text-center text-sm text-[var(--text-secondary)] animate-fade-in"
        data-testid="share-prompt-done"
      >
        ✅ Motto shared to gallery!
      </div>
    );
  }

  const promptText = getPromptText(winner, userSide, isPlayMode);

  return (
    <div
      className="mt-3 flex flex-col items-center gap-2"
      data-testid="share-prompt"
    >
      <p className="text-sm text-[var(--text-secondary)]">{promptText}</p>
      <div className="flex gap-3">
        <button
          onClick={handleShare}
          disabled={status === "submitting"}
          className="px-4 py-1.5 text-sm rounded-lg bg-[var(--bg-tertiary)] border border-[var(--border-subtle)] hover:bg-[var(--bg-secondary)] transition-colors disabled:opacity-50"
          data-testid="share-prompt-submit"
        >
          {status === "submitting" ? "Sharing…" : "Share"}
        </button>
        <button
          onClick={onDismiss}
          className="px-4 py-1.5 text-sm text-[var(--text-tertiary)] hover:text-[var(--text-secondary)] transition-colors"
          data-testid="share-prompt-dismiss"
        >
          Not now
        </button>
      </div>
      {status === "error" && (
        <p className="text-xs text-[var(--text-tertiary)]" data-testid="share-prompt-error">
          Couldn't share — try again later.
        </p>
      )}
    </div>
  );
}
