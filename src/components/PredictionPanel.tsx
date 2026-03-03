/**
 * PredictionPanel — binary prediction (Red/Black/Draw) for spectators.
 *
 * Features:
 * - Three prediction buttons with distribution bars
 * - Lock after selection
 * - Result reveal animation (SC #47): pulse/glow on correct, fade-in message
 * - '🎉 You called it!' or 'Better luck next time'
 */

import { useState, useEffect, useRef } from "react";
import type { PredictionState, PredictionChoice } from "../data/watch-party-types";

export interface PredictionPanelProps {
  prediction: PredictionState;
  onPredict: (choice: PredictionChoice) => void;
}

const CHOICES: { value: PredictionChoice; label: string; color: string }[] = [
  { value: "red", label: "Red", color: "#EF4444" },
  { value: "black", label: "Black", color: "#6366F1" },
  { value: "draw", label: "Draw", color: "#6B7280" },
];

export function PredictionPanel({ prediction, onPredict }: PredictionPanelProps) {
  const { choice, locked, distribution, result } = prediction;
  const totalVotes = distribution.total || 1; // avoid /0

  // Prediction reveal delay — 3-2-1 countdown
  const [countdown, setCountdown] = useState<number | null>(null);
  const [showResult, setShowResult] = useState(false);
  const countdownStarted = useRef(false);

  useEffect(() => {
    if (!result || countdownStarted.current) return;
    countdownStarted.current = true;
    setCountdown(3);
    const tick = (n: number) => {
      if (n <= 0) { setCountdown(null); setShowResult(true); return; }
      setTimeout(() => { setCountdown(n - 1); tick(n - 1); }, 1000);
    };
    tick(3);
  }, [result]);

  return (
    <div
      className="px-3 py-2 border-b border-[var(--border-subtle)]"
      data-testid="prediction-panel"
    >
      <p className="text-[10px] text-[var(--text-tertiary)] uppercase tracking-wider mb-1.5">
        {result ? "Result" : choice ? "Your prediction" : "Who wins?"}
      </p>

      {/* Prediction buttons */}
      <div className="space-y-1">
        {CHOICES.map(opt => {
          const pct = Math.round((distribution[opt.value] / totalVotes) * 100);
          const isSelected = choice === opt.value;
          const isCorrect = showResult && result?.winner === opt.value;
          const isWrong = showResult && result && result.winner !== opt.value;

          return (
            <button
              key={opt.value}
              onClick={() => onPredict(opt.value)}
              disabled={locked || !!choice}
              className={`
                w-full relative overflow-hidden rounded px-2 py-1.5 text-xs text-left
                cursor-pointer disabled:cursor-default transition-all
                ${isSelected ? "ring-2" : ""}
                ${isCorrect && result ? "animate-pulse" : ""}
              `}
              data-correct={isCorrect ? "true" : undefined}
              style={{
                backgroundColor: `${opt.color}15`,
                borderColor: isSelected ? opt.color : "transparent",
                borderWidth: isSelected ? 2 : 1,
                borderStyle: "solid",
                opacity: isWrong && isSelected ? 0.5 : 1,
                boxShadow: isCorrect ? `0 0 12px ${opt.color}80` : undefined,
              }}
              aria-label={`Predict ${opt.label}`}
              data-testid={`predict-${opt.value}`}
            >
              {/* Distribution bar (background fill) */}
              <div
                className="absolute inset-0 transition-all duration-500"
                style={{
                  width: `${pct}%`,
                  backgroundColor: `${opt.color}20`,
                }}
                data-testid={`predict-bar-${opt.value}`}
              />

              {/* Label + percentage */}
              <div className="relative flex justify-between items-center">
                <span
                  className="font-medium"
                  style={{ color: opt.color }}
                >
                  {opt.label}
                  {isSelected && " ✓"}
                  {isCorrect && showResult && " 🎯"}
                </span>
                <span className="tabular-nums text-[var(--text-tertiary)]">
                  {pct}%
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Countdown before reveal */}
      {countdown !== null && (
        <div
          className="mt-2 text-lg text-center font-bold text-[var(--text-primary)]"
          data-testid="prediction-countdown"
          style={{ animation: "fadeIn 200ms ease-out" }}
        >
          {countdown}
        </div>
      )}

      {/* Result reveal message (SC #47) */}
      {showResult && result && (
        <div
          className="mt-2 text-xs text-center"
          data-testid="prediction-result"
          style={{
            animation: "fadeIn 300ms ease-out",
          }}
        >
          {result.correct ? (
            <span className="text-[#34D399] font-medium">🎉 You called it!</span>
          ) : choice ? (
            <span className="text-[var(--text-tertiary)]">Better luck next time</span>
          ) : (
            <span className="text-[var(--text-tertiary)]">
              {result.winner === "draw" ? "Game drawn" : `${result.winner === "red" ? "Red" : "Black"} wins!`}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
