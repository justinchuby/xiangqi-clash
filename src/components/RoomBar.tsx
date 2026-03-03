/**
 * RoomBar — header bar for watch party rooms.
 *
 * Shows: room code, spectator count, connection state dot,
 * copy URL button, leave button.
 * SC #45: '0 watching' shows 'Waiting for spectators...' instead.
 */

import type { ConnectionState } from "../data/watch-party-types";

export interface RoomBarProps {
  roomCode: string;
  spectatorCount: number;
  connectionState: ConnectionState;
  onLeave: () => void;
  onCopyLink?: () => void;
}

const CONNECTION_DOT: Record<ConnectionState, { color: string; label: string }> = {
  connected: { color: "#34D399", label: "Connected" },
  connecting: { color: "#FBBF24", label: "Connecting..." },
  reconnecting: { color: "#FBBF24", label: "Reconnecting..." },
  disconnected: { color: "#F87171", label: "Disconnected" },
};

export function RoomBar({ roomCode, spectatorCount, connectionState, onLeave, onCopyLink }: RoomBarProps) {
  const dot = CONNECTION_DOT[connectionState];

  return (
    <div
      className="flex items-center gap-3 px-4 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-secondary)]"
      data-testid="room-bar"
    >
      {/* Connection dot */}
      <div
        className="w-2 h-2 rounded-full flex-shrink-0"
        style={{ backgroundColor: dot.color }}
        title={dot.label}
        data-testid="connection-dot"
      />

      {/* Room code */}
      <span className="text-xs font-mono text-[var(--text-secondary)]" data-testid="room-code">
        Room: {roomCode}
      </span>

      {/* Copy link */}
      {onCopyLink && (
        <button
          onClick={onCopyLink}
          className="text-[10px] text-[var(--text-tertiary)] cursor-pointer hover:text-[var(--text-primary)]"
          data-testid="copy-link-btn"
        >
          📋 Copy Link
        </button>
      )}

      {/* Spacer */}
      <div className="flex-1" />

      {/* Spectator count (SC #45) */}
      <span className="text-xs text-[var(--text-tertiary)]" data-testid="spectator-count">
        {spectatorCount === 0
          ? "Waiting for spectators..."
          : `👥 ${spectatorCount} watching`}
      </span>

      {/* Leave button */}
      <button
        onClick={onLeave}
        className="text-xs text-[var(--text-tertiary)] cursor-pointer hover:text-[var(--text-primary)]"
        data-testid="leave-btn"
      >
        ✕ Leave
      </button>
    </div>
  );
}
