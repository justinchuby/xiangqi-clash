/**
 * ChampionScreen — tournament victory ceremony.
 *
 * 64px seal with double glow + 32 particles + staggered 1.3s entrance,
 * full bracket behind, results list (gold/silver/bronze/4th),
 * 'New Tournament' + 'Home' buttons.
 */

import { useState, useEffect, useMemo } from "react";
import { ARCHETYPES, type ArchetypeId } from "../archetypes";
import { ChineseSeal } from "./ChineseSeal";
import { TournamentBracket } from "./TournamentBracket";
import {
  PLACEMENT_MEDALS,
  CHAMPION_PARTICLE_COUNT,
  CHAMPION_ENTRANCE_DURATION,
  type TournamentState,
} from "../data/tournament-types";

interface ChampionScreenProps {
  state: TournamentState;
  placements: ArchetypeId[];
  onNewTournament: () => void;
  onHome: () => void;
}

interface Particle {
  id: number;
  x: number;
  y: number;
  angle: number;
  speed: number;
  size: number;
  color: string;
  delay: number;
}

export function ChampionScreen({ state, placements, onNewTournament, onHome }: ChampionScreenProps) {
  const [showCeremony, setShowCeremony] = useState(false);
  const champion = ARCHETYPES[placements[0]];

  // Staggered entrance animation
  useEffect(() => {
    const timer = setTimeout(() => setShowCeremony(true), 100);
    return () => clearTimeout(timer);
  }, []);

  // Generate particles
  const particles = useMemo(() => {
    const result: Particle[] = [];
    for (let i = 0; i < CHAMPION_PARTICLE_COUNT; i++) {
      result.push({
        id: i,
        x: 50 + (Math.random() - 0.5) * 30,
        y: 30 + (Math.random() - 0.5) * 20,
        angle: Math.random() * 360,
        speed: 1 + Math.random() * 2,
        size: 2 + Math.random() * 4,
        color: i % 2 === 0 ? "#FFD700" : champion.auraColor,
        delay: Math.random() * CHAMPION_ENTRANCE_DURATION,
      });
    }
    return result;
  }, [champion.auraColor]);

  return (
    <div
      className="min-h-screen bg-[var(--bg-primary)] flex flex-col items-center justify-center px-4 py-8 relative overflow-hidden"
      data-testid="champion-screen"
    >
      {/* Particle burst */}
      <div className="absolute inset-0 pointer-events-none" data-testid="champion-particles">
        {particles.map(p => (
          <div
            key={p.id}
            className="absolute rounded-full"
            style={{
              left: `${p.x}%`,
              top: `${p.y}%`,
              width: p.size,
              height: p.size,
              backgroundColor: p.color,
              opacity: showCeremony ? 0 : 1,
              animation: showCeremony
                ? `particleBurst ${CHAMPION_ENTRANCE_DURATION}s ease-out ${p.delay}s forwards`
                : undefined,
            }}
          />
        ))}
      </div>

      {/* Champion seal with double glow */}
      <div
        className="relative mb-6"
        style={{
          opacity: showCeremony ? 1 : 0,
          transform: showCeremony ? "scale(1)" : "scale(0.5)",
          transition: `all ${CHAMPION_ENTRANCE_DURATION}s cubic-bezier(0.34, 1.56, 0.64, 1)`,
        }}
        data-testid="champion-seal"
      >
        <div
          className="rounded-full p-4"
          style={{
            boxShadow: `0 0 24px ${champion.auraColor}60, 0 0 48px ${champion.auraColor}30`,
          }}
        >
          <ChineseSeal character={champion.seal} color={champion.auraColor} size={64} />
        </div>
      </div>

      {/* Champion name */}
      <h1
        className="text-2xl font-bold text-[var(--text-primary)] mb-1"
        style={{
          opacity: showCeremony ? 1 : 0,
          transition: `opacity ${CHAMPION_ENTRANCE_DURATION}s ease-out 0.3s`,
        }}
      >
        🏆 {champion.title}
      </h1>
      <p
        className="text-sm text-[var(--text-tertiary)] mb-6"
        style={{
          opacity: showCeremony ? 1 : 0,
          transition: `opacity ${CHAMPION_ENTRANCE_DURATION}s ease-out 0.5s`,
        }}
      >
        Tournament Champion!
      </p>

      {/* Results list */}
      <div
        className="w-full max-w-sm mb-6"
        data-testid="champion-placements"
        style={{
          opacity: showCeremony ? 1 : 0,
          transition: `opacity ${CHAMPION_ENTRANCE_DURATION}s ease-out 0.7s`,
        }}
      >
        {placements.map((archId, i) => {
          const arch = ARCHETYPES[archId];
          const medal = PLACEMENT_MEDALS[i];
          return (
            <div
              key={archId}
              className="flex items-center gap-3 py-2 px-3 rounded-lg mb-1"
              style={{
                backgroundColor: i === 0 ? `${medal.color}15` : undefined,
                borderLeft: `3px solid ${medal.color}`,
              }}
              data-testid={`placement-${i + 1}`}
            >
              <span className="text-lg w-8 text-center">{medal.emoji}</span>
              <ChineseSeal character={arch.seal} color={arch.auraColor} size={20} />
              <span className="text-sm font-medium text-[var(--text-primary)] flex-1">
                {arch.title}
              </span>
              <span className="text-xs text-[var(--text-tertiary)]">{medal.label}</span>
            </div>
          );
        })}
      </div>

      {/* Bracket (compact) behind */}
      <div
        className="w-full max-w-lg mb-6 opacity-60"
        style={{
          opacity: showCeremony ? 0.6 : 0,
          transition: `opacity ${CHAMPION_ENTRANCE_DURATION}s ease-out 0.9s`,
        }}
      >
        <TournamentBracket state={state} compact />
      </div>

      {/* Action buttons */}
      <div
        className="flex gap-3"
        style={{
          opacity: showCeremony ? 1 : 0,
          transition: `opacity ${CHAMPION_ENTRANCE_DURATION}s ease-out 1.1s`,
        }}
      >
        <button
          onClick={onHome}
          className="px-5 py-2 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] cursor-pointer hover:bg-[var(--bg-tertiary)]"
          data-testid="champion-home"
        >
          🏠 Home
        </button>
        <button
          onClick={onNewTournament}
          className="px-5 py-2 rounded-lg bg-[var(--accent-primary)] text-white text-sm font-medium cursor-pointer hover:opacity-90"
          data-testid="champion-new-tournament"
        >
          🏆 New Tournament
        </button>
      </div>

      {/* Particle animation keyframes */}
      <style>{`
        @keyframes particleBurst {
          0% { transform: translate(0, 0) scale(1); opacity: 1; }
          100% { transform: translate(var(--px, 40px), var(--py, -60px)) scale(0); opacity: 0; }
        }
      `}</style>
    </div>
  );
}
