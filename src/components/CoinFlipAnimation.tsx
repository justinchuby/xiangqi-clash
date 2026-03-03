/**
 * CoinFlipAnimation — dramatic coin flip for double-draw resolution.
 *
 * ChineseSeal 3D spin, minimum 2s animation (SC #44),
 * dramatic reveal with glow.
 */

import { useState, useEffect, useRef } from "react";
import { ARCHETYPES, type ArchetypeId } from "../archetypes";
import { ChineseSeal } from "./ChineseSeal";
import { COIN_FLIP_MIN_DURATION_MS } from "../data/tournament-types";

interface CoinFlipAnimationProps {
  red: ArchetypeId;
  black: ArchetypeId;
  /** The pre-determined winner (animation plays, then reveals) */
  winner: ArchetypeId;
  /** Called after reveal animation completes */
  onComplete: () => void;
}

export function CoinFlipAnimation({ red, black, winner, onComplete }: CoinFlipAnimationProps) {
  const [phase, setPhase] = useState<"spinning" | "revealed">("spinning");
  const startTime = useRef(Date.now());

  useEffect(() => {
    const elapsed = Date.now() - startTime.current;
    const remaining = Math.max(COIN_FLIP_MIN_DURATION_MS - elapsed, 0);

    const spinTimer = setTimeout(() => {
      setPhase("revealed");
    }, remaining);

    return () => clearTimeout(spinTimer);
  }, []);

  useEffect(() => {
    if (phase !== "revealed") return;
    const completeTimer = setTimeout(onComplete, 1500);
    return () => clearTimeout(completeTimer);
  }, [phase, onComplete]);

  const winnerArch = ARCHETYPES[winner];
  const redArch = ARCHETYPES[red];
  const blackArch = ARCHETYPES[black];

  return (
    <div
      className="fixed inset-0 bg-black/80 flex items-center justify-center z-50"
      data-testid="coin-flip-overlay"
    >
      <div className="text-center">
        <p className="text-xs text-gray-400 uppercase tracking-wider mb-4">
          Double Draw — Coin Flip!
        </p>

        {phase === "spinning" ? (
          <div data-testid="coin-spinning">
            {/* Alternating seals — simulates 3D spin */}
            <div className="relative w-[80px] h-[80px] mx-auto mb-4">
              <div
                className="absolute inset-0 flex items-center justify-center"
                style={{
                  animation: `coinSpin ${COIN_FLIP_MIN_DURATION_MS}ms linear`,
                }}
              >
                <ChineseSeal character={redArch.seal} color={redArch.auraColor} size={64} />
              </div>
              <div
                className="absolute inset-0 flex items-center justify-center"
                style={{
                  animation: `coinSpinB ${COIN_FLIP_MIN_DURATION_MS}ms linear`,
                }}
              >
                <ChineseSeal character={blackArch.seal} color={blackArch.auraColor} size={64} />
              </div>
            </div>
            <p className="text-lg text-white animate-pulse">Flipping...</p>
          </div>
        ) : (
          <div data-testid="coin-revealed" style={{ animation: "fadeIn 400ms ease-out" }}>
            {/* Winner reveal with glow */}
            <div
              className="w-[80px] h-[80px] mx-auto mb-4 rounded-full flex items-center justify-center"
              style={{
                boxShadow: `0 0 24px ${winnerArch.auraColor}80, 0 0 48px ${winnerArch.auraColor}40`,
              }}
            >
              <ChineseSeal character={winnerArch.seal} color={winnerArch.auraColor} size={64} />
            </div>
            <p className="text-xl font-bold text-white mb-1">{winnerArch.title}</p>
            <p className="text-sm text-gray-400">advances by coin flip!</p>
          </div>
        )}

        {/* The two contestants */}
        <div className="flex items-center justify-center gap-8 mt-6">
          <div className={`flex flex-col items-center ${winner === red && phase === "revealed" ? "" : "opacity-50"}`}>
            <ChineseSeal character={redArch.seal} color={redArch.auraColor} size={24} />
            <span className="text-[10px] text-gray-400 mt-1">{redArch.title}</span>
          </div>
          <div className={`flex flex-col items-center ${winner === black && phase === "revealed" ? "" : "opacity-50"}`}>
            <ChineseSeal character={blackArch.seal} color={blackArch.auraColor} size={24} />
            <span className="text-[10px] text-gray-400 mt-1">{blackArch.title}</span>
          </div>
        </div>
      </div>

      {/* CSS animations for coin spin */}
      <style>{`
        @keyframes coinSpin {
          0%, 100% { opacity: 1; transform: scaleX(1); }
          25% { opacity: 0; transform: scaleX(0); }
          50% { opacity: 1; transform: scaleX(1); }
          75% { opacity: 0; transform: scaleX(0); }
        }
        @keyframes coinSpinB {
          0%, 100% { opacity: 0; transform: scaleX(0); }
          25% { opacity: 1; transform: scaleX(1); }
          50% { opacity: 0; transform: scaleX(0); }
          75% { opacity: 1; transform: scaleX(1); }
        }
      `}</style>
    </div>
  );
}
