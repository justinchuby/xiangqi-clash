/**
 * JoinContextBanner — brief context banner when spectator joins mid-game.
 *
 * SC #44: Shows 'Game in progress — Move N · Archetype vs Archetype · Difficulty · N watching'
 * Auto-dismisses after 5 seconds.
 */

import { useState, useEffect } from "react";
import { getArchetype, type ArchetypeId } from "../archetypes";
import { CONTEXT_BANNER_DURATION } from "../data/watch-party-types";

export interface JoinContextBannerProps {
  moveCount: number;
  redArchetype: ArchetypeId;
  blackArchetype: ArchetypeId;
  difficulty?: string;
  spectatorCount: number;
}

export function JoinContextBanner({
  moveCount, redArchetype, blackArchetype, difficulty, spectatorCount,
}: JoinContextBannerProps) {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => setVisible(false), CONTEXT_BANNER_DURATION);
    return () => clearTimeout(timer);
  }, []);

  if (!visible) return null;

  const redArch = getArchetype(redArchetype);
  const blackArch = getArchetype(blackArchetype);

  return (
    <div
      className="mx-4 mt-2 px-3 py-2 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] animate-fade-in"
      data-testid="join-context-banner"
      style={{ animation: "fadeIn 200ms ease-out" }}
    >
      Game in progress — Move {moveCount}
      {" · "}
      {redArch.name} vs {blackArch.name}
      {difficulty && ` · ${difficulty}`}
      {" · "}
      {spectatorCount} watching
    </div>
  );
}
