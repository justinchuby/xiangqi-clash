/**
 * Momentum alert — BRILLIANT!/BLUNDER!/GREAT!/MISTAKE! overlay.
 *
 * Ported from Chess Clash — eval-delta driven, game-agnostic.
 * Adapts text for Xiangqi-specific move descriptions.
 */

import type { Side } from "../types";

export interface MomentumAlertData {
  type: "brilliant" | "great" | "blunder" | "mistake";
  player: Side;
  playerName?: string;
}

const ALERT_CONFIG: Record<
  MomentumAlertData["type"],
  { text: string; emoji: string; color: string }
> = {
  brilliant: { text: "BRILLIANT!", emoji: "✨", color: "#FFD700" },
  great: { text: "GREAT MOVE", emoji: "💪", color: "#34D399" },
  blunder: { text: "BLUNDER!", emoji: "💥", color: "#EF4444" },
  mistake: { text: "MISTAKE", emoji: "😬", color: "#FBBF24" },
};

export interface MomentumAlertProps {
  alert: MomentumAlertData | null;
}

export function MomentumAlert({ alert }: MomentumAlertProps) {
  if (!alert) return null;

  const config = ALERT_CONFIG[alert.type];

  return (
    <div
      className="absolute inset-0 flex items-center justify-center pointer-events-none z-20"
      role="alert"
      aria-live="assertive"
    >
      <div
        className="text-center"
        style={{ animation: "scale-fade 2000ms ease-out forwards" }}
      >
        <p className="text-5xl mb-1">{config.emoji}</p>
        <p
          className="text-3xl font-black tracking-wider"
          style={{
            color: config.color,
            textShadow: "0 2px 8px rgba(0,0,0,0.5)",
          }}
        >
          {config.text}
        </p>
        {alert.playerName && (
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            {alert.playerName}
          </p>
        )}
      </div>
    </div>
  );
}
