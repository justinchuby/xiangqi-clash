/**
 * WatchPartyPanel — host-side panel for creating and managing a watch party room.
 *
 * Features:
 * - 'Start Watch Party' button to create a room
 * - Room code display + copy URL
 * - Live spectator count (SC #45: 'Waiting for spectators...' when 0)
 * - First spectator toast (SC #46)
 * - Compact chat overlay for host
 * - Close room button
 *
 * Phase 14 — Watch Party.
 */

import { useState, useCallback, useEffect, useRef } from "react";
import type { ChatMessage } from "../data/watch-party-types";

export interface WatchPartyPanelProps {
  /** Whether a room is currently active */
  isActive: boolean;
  /** Room code (8-char alphanumeric) */
  roomCode: string | null;
  /** Current spectator count */
  spectatorCount: number;
  /** Recent chat messages (last ~10 for compact overlay) */
  chatMessages: ChatMessage[];
  /** Called when host starts a watch party */
  onCreateRoom: () => void;
  /** Called when host closes the room */
  onCloseRoom: () => void;
}

export function WatchPartyPanel({
  isActive,
  roomCode,
  spectatorCount,
  chatMessages,
  onCreateRoom,
  onCloseRoom,
}: WatchPartyPanelProps) {
  const [linkCopied, setLinkCopied] = useState(false);
  const [firstJoinShown, setFirstJoinShown] = useState(false);
  const [showFirstJoinToast, setShowFirstJoinToast] = useState(false);
  const prevCountRef = useRef(0);

  // First spectator join toast (SC #46)
  useEffect(() => {
    if (spectatorCount >= 1 && prevCountRef.current === 0 && !firstJoinShown) {
      setShowFirstJoinToast(true);
      setFirstJoinShown(true);
      const timer = setTimeout(() => setShowFirstJoinToast(false), 3000);
      return () => clearTimeout(timer);
    }
    prevCountRef.current = spectatorCount;
  }, [spectatorCount, firstJoinShown]);

  const handleCopyLink = useCallback(() => {
    if (!roomCode) return;
    const url = `${window.location.origin}${window.location.pathname}#/watch/${roomCode}`;
    try {
      navigator.clipboard?.writeText(url);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2000);
    } catch { /* ignore */ }
  }, [roomCode]);

  // Not active — show start button
  if (!isActive) {
    return (
      <div className="p-3" data-testid="watch-party-panel">
        <button
          onClick={onCreateRoom}
          className="w-full py-2 px-3 rounded-lg text-xs font-medium bg-[var(--bg-tertiary)] border border-[var(--border-subtle)] text-[var(--text-secondary)] cursor-pointer hover:text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] transition-colors"
          data-testid="start-watch-party"
        >
          👥 Start Watch Party
        </button>
      </div>
    );
  }

  // Active room
  const recentChat = chatMessages.slice(-8);

  return (
    <div className="p-3 space-y-2" data-testid="watch-party-panel">
      {/* Room header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-[#34D399]" />
          <span className="text-xs font-mono text-[var(--text-secondary)]" data-testid="wp-room-code">
            {roomCode}
          </span>
        </div>
        <span className="text-[10px] text-[var(--text-tertiary)]" data-testid="wp-spectator-count">
          {spectatorCount === 0
            ? "Waiting for spectators..."
            : `👥 ${spectatorCount} watching`}
        </span>
      </div>

      {/* Copy link */}
      <button
        onClick={handleCopyLink}
        className="w-full py-1.5 rounded text-[10px] bg-[var(--bg-tertiary)] border border-[var(--border-subtle)] text-[var(--text-tertiary)] cursor-pointer hover:text-[var(--text-primary)]"
        data-testid="wp-copy-link"
      >
        {linkCopied ? "✓ Link copied!" : "📋 Copy Watch Party Link"}
      </button>

      {/* First spectator toast (SC #46) */}
      {showFirstJoinToast && (
        <div
          className="text-xs text-center text-[#34D399] py-1 animate-fade-in"
          data-testid="first-spectator-toast"
        >
          Someone is watching! 👁
        </div>
      )}

      {/* Compact chat overlay */}
      {recentChat.length > 0 && (
        <div
          className="max-h-[120px] overflow-y-auto space-y-0.5 px-2 py-1 rounded bg-[var(--bg-tertiary)] border border-[var(--border-subtle)]"
          data-testid="wp-chat-overlay"
        >
          {recentChat.map(msg => (
            <div key={msg.id} className="text-[10px]">
              {msg.type === "system" ? (
                <span className="text-[var(--text-tertiary)] italic">{msg.text}</span>
              ) : (
                <>
                  <span className="font-medium text-[var(--text-secondary)]">{msg.sender}</span>
                  <span className="text-[var(--text-tertiary)]">: {msg.text}</span>
                </>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Close room */}
      <button
        onClick={onCloseRoom}
        className="w-full py-1.5 rounded text-[10px] text-[var(--text-tertiary)] cursor-pointer hover:text-[#F87171]"
        data-testid="wp-close-room"
      >
        ✕ Close Watch Party
      </button>
    </div>
  );
}
