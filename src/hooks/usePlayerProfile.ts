/**
 * Player profile — persistent identity in localStorage.
 *
 * Stores player name, total games, and creation date.
 * Favorite archetype and rival are computed from match history,
 * not stored directly (single source of truth = match entries).
 */

import { useState, useCallback, useMemo } from "react";
import type { ArchetypeId } from "../archetypes";
import type { MatchEntry } from "./useMatchHistory";

export interface PlayerProfile {
  name: string;
  createdAt: number;
}

const STORAGE_KEY = "xiangqi-clash-profile";

const DEFAULT_PROFILE: PlayerProfile = {
  name: "Commander",
  createdAt: Date.now(),
};

function loadProfile(): PlayerProfile {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PROFILE, createdAt: Date.now() };
    const parsed = JSON.parse(raw);
    return {
      name: parsed.name ?? DEFAULT_PROFILE.name,
      createdAt: parsed.createdAt ?? Date.now(),
    };
  } catch {
    return { ...DEFAULT_PROFILE, createdAt: Date.now() };
  }
}

function saveProfile(profile: PlayerProfile): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // localStorage unavailable
  }
}

/** Compute the most-played archetype from match history */
export function getFavoriteArchetype(
  entries: MatchEntry[],
): ArchetypeId | null {
  const counts: Partial<Record<ArchetypeId, number>> = {};

  for (const entry of entries) {
    if (entry.mode === "play" && entry.humanSide) {
      const arch = entry.humanSide === "red" ? entry.redArchetype : entry.blackArchetype;
      counts[arch] = (counts[arch] ?? 0) + 1;
    }
  }

  let maxArch: ArchetypeId | null = null;
  let maxCount = 0;
  for (const [arch, count] of Object.entries(counts)) {
    if (count! > maxCount) {
      maxCount = count!;
      maxArch = arch as ArchetypeId;
    }
  }

  return maxArch;
}

/** Compute the most-faced AI archetype */
export function getFavoriteRival(
  entries: MatchEntry[],
): { archetype: ArchetypeId; games: number } | null {
  const counts: Partial<Record<ArchetypeId, number>> = {};

  for (const entry of entries) {
    if (entry.mode === "play" && entry.humanSide) {
      const aiArch = entry.humanSide === "red" ? entry.blackArchetype : entry.redArchetype;
      counts[aiArch] = (counts[aiArch] ?? 0) + 1;
    }
  }

  let maxArch: ArchetypeId | null = null;
  let maxCount = 0;
  for (const [arch, count] of Object.entries(counts)) {
    if (count! > maxCount) {
      maxCount = count!;
      maxArch = arch as ArchetypeId;
    }
  }

  return maxArch ? { archetype: maxArch, games: maxCount } : null;
}

export function usePlayerProfile(matchEntries: MatchEntry[]) {
  const [profile, setProfile] = useState<PlayerProfile>(loadProfile);

  const updateName = useCallback((name: string) => {
    setProfile((prev) => {
      const next = { ...prev, name: name.slice(0, 20) };
      saveProfile(next);
      return next;
    });
  }, []);

  const totalGames = matchEntries.length;
  const favoriteArchetype = useMemo(
    () => getFavoriteArchetype(matchEntries),
    [matchEntries],
  );
  const favoriteRival = useMemo(
    () => getFavoriteRival(matchEntries),
    [matchEntries],
  );

  return { profile, updateName, totalGames, favoriteArchetype, favoriteRival };
}
