/**
 * Player card — AI identity, mood, thinking indicator, captured pieces.
 *
 * Extended with archetype visual identity: persistent aura glow,
 * Chinese seal avatar, and "Powered by [Archetype]" label.
 * Mood glow is transient (300ms decision), archetype aura is persistent.
 */

import { useTranslation } from "react-i18next";
import { ChineseSeal } from "./ChineseSeal";
import { ClockDisplay } from "./ClockDisplay";
import { ThinkingBubble } from "./ThinkingBubble";
import { getArchetype } from "../archetypes";
import { getDifficultyInfo } from "../difficulty";
import type { Side, PlayerConfig, Mood, PieceType, ThinkingPhase } from "../types";
import { RED_CHARS, BLACK_CHARS } from "../types";

const MOOD_CONFIG: Record<Mood, { emoji: string; labelKey: string }> = {
  confident: { emoji: "😎", labelKey: "mood.confident" },
  focused: { emoji: "🤔", labelKey: "mood.focused" },
  neutral: { emoji: "😐", labelKey: "mood.neutral" },
  nervous: { emoji: "😰", labelKey: "mood.nervous" },
  desperate: { emoji: "😱", labelKey: "mood.desperate" },
  overconfident: { emoji: "😏", labelKey: "mood.overconfident" },
};

const MOOD_BAR: Record<Mood, number> = {
  confident: 90,
  focused: 70,
  neutral: 50,
  nervous: 30,
  desperate: 10,
  overconfident: 80,
};

/** Piece value ordering for captured display */
const PIECE_ORDER: PieceType[] = ["r", "c", "n", "a", "b", "p"];

export interface PlayerCardProps {
  player: PlayerConfig;
  playerColor: Side;
  isActive: boolean;
  isThinking: boolean;
  thinkingPhase: ThinkingPhase | null;
  thinkingTime: number | null;
  mood: Mood;
  capturedPieces: string[];
  materialAdvantage: number;
  deliberation: string;
  isDeliberationStreaming: boolean;
  /** Human-specific: number of moves made */
  humanMoveCount?: number;
  /** Profile name override (from persistent profile) */
  profileName?: string;
  /** Clock: time in ms (remaining for human, elapsed for AI) */
  clockTimeMs?: number;
  /** Clock: whether this player is human */
  clockIsHuman?: boolean;
  /** Clock: whether this player's clock is active */
  clockIsActive?: boolean;
  /** Clock: last Fischer increment applied */
  clockLastIncrement?: number | null;
  /** Clock: whether time control is enabled */
  clockIsEnabled?: boolean;
  /** Difficulty level (shown as badge when not standard) — SC #30 */
  difficulty?: import("../difficulty").DifficultyLevel;
}

export function PlayerCard({
  player,
  playerColor,
  isActive,
  isThinking,
  thinkingPhase,
  thinkingTime,
  mood,
  capturedPieces,
  materialAdvantage,
  deliberation,
  isDeliberationStreaming,
  humanMoveCount,
  profileName,
  clockTimeMs,
  clockIsHuman,
  clockIsActive,
  clockLastIncrement,
  clockIsEnabled,
  difficulty,
}: PlayerCardProps) {
  const { t } = useTranslation();
  const moodInfo = MOOD_CONFIG[mood];
  const moodColor = `var(--mood-${mood})`;
  const playerPrimary = `var(--player-${playerColor}-primary)`;
  const barPercent = MOOD_BAR[mood];
  const charMap = playerColor === "red" ? RED_CHARS : BLACK_CHARS;

  const archetype = getArchetype(player.archetypeId);
  const isHuman = player.isHuman ?? false;

  // --- Human player: simplified card (no ThinkingBubble, no mood, no motto) ---
  if (isHuman) {
    const humanAura = `0 0 24px ${archetype.auraColor}33`;
    const humanGlow = isActive
      ? `0 0 20px color-mix(in srgb, ${playerPrimary} 20%, transparent), ${humanAura}`
      : humanAura;

    return (
      <div className="relative">
        <div
          className="rounded-xl p-4 transition-all duration-300"
          style={{
            background: "var(--bg-secondary)",
            border: `2px solid ${isActive ? playerPrimary : "var(--border-subtle)"}`,
            boxShadow: humanGlow,
          }}
        >
          {/* Header */}
          <div className="flex items-center gap-3 mb-2">
            <ChineseSeal
              character={archetype.seal}
              color={archetype.auraColor}
              size={32}
            />
            <div className="flex-1 min-w-0">
              <span className="font-semibold text-[var(--text-primary)] truncate block">
                {profileName || player.name}
              </span>
              <p
                className="text-[10px] truncate"
                style={{ color: archetype.auraColor, opacity: 0.7 }}
              >
                {archetype.title}
              </p>
            </div>
          </div>

          {/* Clock display */}
          {clockIsEnabled && (
            <ClockDisplay
              timeMs={clockTimeMs ?? 0}
              side={playerColor}
              isHuman={clockIsHuman ?? true}
              isActive={clockIsActive ?? false}
              lastIncrement={clockLastIncrement ?? null}
              isEnabled={clockIsEnabled ?? false}
            />
          )}

          {/* Turn indicator */}
          {isActive && (
            <div className="flex items-center gap-2 mb-2 text-xs text-[var(--text-secondary)]">
              <span
                className="inline-block w-2 h-2 rounded-full"
                style={{
                  background: "var(--mood-confident)",
                  animation: "pulse 1.5s ease-in-out infinite",
                }}
              />
              <span>{t("player.yourTurn", { archetype: archetype.name })}</span>
            </div>
          )}

          {/* Move count + captured pieces */}
          <div className="flex items-center gap-2 text-xs text-[var(--text-tertiary)] mb-1">
            <span>{(humanMoveCount ?? 0) === 0 ? t("player.ready") : t("player.moveCount", { count: humanMoveCount })}</span>
          </div>

          {/* Captured Pieces */}
          {capturedPieces.length > 0 && (
            <div className="flex items-center gap-1 text-sm">
              <span className="text-[var(--text-tertiary)] text-xs mr-1">
                {t("player.captured")}
              </span>
              {[...capturedPieces]
                .sort(
                  (a, b) =>
                    PIECE_ORDER.indexOf(a as PieceType) -
                    PIECE_ORDER.indexOf(b as PieceType),
                )
                .map((p, i) => (
                  <span key={`${p}-${i}`} className="text-[var(--text-secondary)]">
                    {charMap[p as PieceType] ?? p}
                  </span>
                ))}
              {materialAdvantage !== 0 && (
                <span
                  className="text-xs ml-1"
                  style={{
                    color:
                      materialAdvantage > 0
                        ? "var(--mood-confident)"
                        : "var(--mood-desperate)",
                  }}
                >
                  {materialAdvantage > 0 ? "+" : ""}
                  {materialAdvantage}
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  // --- AI player: full personality card ---
  const isOverconfident = mood === "overconfident";
  const isDecisionPhase =
    thinkingPhase === "decision_glow" || thinkingPhase === "sacred_beat";

  // Layered glow: archetype aura (persistent 20%) + mood glow (transient decision phase)
  const archetypeAura = `0 0 24px ${archetype.auraColor}33`;
  const glowShadow = isDecisionPhase
    ? `0 0 32px color-mix(in srgb, ${moodColor} 50%, transparent), 0 0 8px color-mix(in srgb, ${moodColor} 30%, transparent), ${archetypeAura}`
    : isActive
      ? `0 0 20px color-mix(in srgb, ${playerPrimary} 20%, transparent), ${archetypeAura}`
      : archetypeAura;

  return (
    <div className="relative">
      {/* Thinking Bubble */}
      {isActive && (deliberation || isDeliberationStreaming) && (
        <ThinkingBubble
          text={deliberation}
          isStreaming={isDeliberationStreaming}
          player={playerColor}
          auraColor={archetype.auraColor}
        />
      )}

      <div
        className="rounded-xl p-4 transition-all duration-300"
        style={{
          background: "var(--bg-secondary)",
          border: `2px solid ${isDecisionPhase ? moodColor : isActive ? playerPrimary : "var(--border-subtle)"}`,
          boxShadow: glowShadow,
          animation: isOverconfident && !isDecisionPhase
            ? "overconfident-flicker 1.5s ease-in-out infinite"
            : undefined,
        }}
      >
        {/* Header */}
        <div className="flex items-center gap-3 mb-2">
          <ChineseSeal
            character={archetype.seal}
            color={archetype.auraColor}
            size={32}
          />
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-[var(--text-primary)] truncate">
                {player.name}
              </span>
              <span className="text-lg">{moodInfo.emoji}</span>
            </div>
            {/* Motto */}
            <p
              className="text-xs italic truncate"
              style={{ color: playerPrimary, opacity: 0.8 }}
              title={player.motto}
            >
              "{player.motto}"
            </p>
            {/* Archetype identity */}
            <p
              className="text-[10px] truncate"
              style={{ color: archetype.auraColor, opacity: 0.7 }}
            >
              {archetype.title}
            </p>
            {/* Difficulty badge — hidden for standard (SC #30) */}
            {difficulty && difficulty !== "standard" && (
              <span
                className="text-[10px]"
                style={{ opacity: 0.6 }}
                data-testid="difficulty-badge"
              >
                {getDifficultyInfo(difficulty).emoji} {getDifficultyInfo(difficulty).label}
              </span>
            )}
          </div>
        </div>

        {/* Clock display (AI: elapsed time) */}
        {clockIsEnabled && (
          <ClockDisplay
            timeMs={clockTimeMs ?? 0}
            side={playerColor}
            isHuman={clockIsHuman ?? false}
            isActive={clockIsActive ?? false}
            lastIncrement={clockLastIncrement ?? null}
            isEnabled={clockIsEnabled ?? false}
          />
        )}

        {/* Thinking Indicator */}
        {isActive && isThinking && (
          <div className="flex items-center gap-2 mb-2 text-xs text-[var(--text-secondary)]">
            <span style={{ color: playerPrimary }}>●</span>
            <span>
              {thinkingPhase === "revealing" ? t("player.revealing") : t("player.thinking")}
              <span className="inline-block w-6">...</span>
            </span>
            {thinkingTime !== null && (
              <span className="text-[var(--text-tertiary)]">
                {(thinkingTime / 1000).toFixed(1)}s
              </span>
            )}
          </div>
        )}

        {/* Mood Bar */}
        <div className="flex items-center gap-2 mb-2">
          <div
            className="flex-1 h-1.5 rounded-full overflow-hidden"
            style={{ background: "var(--bg-tertiary)" }}
          >
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                width: `${barPercent}%`,
                background: moodColor,
              }}
            />
          </div>
          <span className="text-xs text-[var(--text-tertiary)] w-20 text-right">
            {t(moodInfo.labelKey)}
          </span>
        </div>

        {/* Captured Pieces */}
        {capturedPieces.length > 0 && (
          <div className="flex items-center gap-1 text-sm">
            <span className="text-[var(--text-tertiary)] text-xs mr-1">
              {t("player.captured")}
            </span>
            {[...capturedPieces]
              .sort(
                (a, b) =>
                  PIECE_ORDER.indexOf(a as PieceType) -
                  PIECE_ORDER.indexOf(b as PieceType),
              )
              .map((p, i) => (
                <span key={`${p}-${i}`} className="text-[var(--text-secondary)]">
                  {charMap[p as PieceType] ?? p}
                </span>
              ))}
            {materialAdvantage !== 0 && (
              <span
                className="text-xs ml-1"
                style={{
                  color:
                    materialAdvantage > 0
                      ? "var(--mood-confident)"
                      : "var(--mood-desperate)",
                }}
              >
                {materialAdvantage > 0 ? "+" : ""}
                {materialAdvantage}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
