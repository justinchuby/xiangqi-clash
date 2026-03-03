/**
 * Tests for tournament engine — pure logic for bracket seeding,
 * state machine transitions, draw resolution, and localStorage persistence.
 *
 * Phase 15.
 */

import { describe, it, expect, beforeEach, vi } from "vitest";
import type { ArchetypeId } from "../../archetypes";
import type { LeaderboardEntry } from "../../data/leaderboard-types";
import type { TournamentConfig, TournamentState } from "../../data/tournament-types";
import { TOURNAMENT_STALE_MS } from "../../data/tournament-types";
import {
  seedBracket,
  createTournamentState,
  getNextMatchId,
  getNextPhase,
  resolveMatchResult,
  resolveCoinFlip,
  applyCoinFlipResult,
  advanceTournament,
  startCurrentMatch,
  saveTournamentState,
  loadTournamentState,
  clearTournamentState,
  saveTournamentPrefs,
  loadTournamentPrefs,
} from "../tournament-engine";

// === Test Helpers ===

function makeRankings(
  data: Array<{ id: ArchetypeId; winRate: number; totalGames: number }>,
): LeaderboardEntry[] {
  return data.map(({ id, winRate, totalGames }) => ({
    id,
    winRate,
    totalGames,
    wins: Math.round(totalGames * winRate),
    losses: Math.round(totalGames * (1 - winRate)),
    draws: 0,
    avgMoves: 50,
    avgDurationS: 120,
    brilliantRate: 0.1,
    blunderRate: 0.05,
  }));
}

function makeConfig(
  archetypes: [ArchetypeId, ArchetypeId, ArchetypeId, ArchetypeId] = [
    "philosopher",
    "tactician",
    "scholar",
    "trickster",
  ],
): TournamentConfig {
  return {
    archetypes,
    difficulty: "standard",
    speed: "medium",
  };
}

function makeTournament(): TournamentState {
  return createTournamentState(makeConfig());
}

// === Bracket Seeding ===

describe("seedBracket", () => {
  it("seeds by win rate descending", () => {
    const rankings = makeRankings([
      { id: "philosopher", winRate: 0.6, totalGames: 10 },
      { id: "tactician", winRate: 0.8, totalGames: 10 },
      { id: "scholar", winRate: 0.4, totalGames: 10 },
      { id: "trickster", winRate: 0.7, totalGames: 10 },
    ]);
    const seeded = seedBracket(
      ["philosopher", "tactician", "scholar", "trickster"],
      rankings,
    );
    expect(seeded).toEqual(["tactician", "trickster", "philosopher", "scholar"]);
  });

  it("falls back to random when no leaderboard data", () => {
    const seeded = seedBracket(
      ["philosopher", "tactician", "scholar", "trickster"],
      [],
    );
    // Should contain all 4 archetypes in some order
    expect(seeded).toHaveLength(4);
    expect(new Set(seeded)).toEqual(
      new Set(["philosopher", "tactician", "scholar", "trickster"]),
    );
  });

  it("falls back to random when all have 0 games", () => {
    const rankings = makeRankings([
      { id: "philosopher", winRate: 0, totalGames: 0 },
      { id: "tactician", winRate: 0, totalGames: 0 },
    ]);
    const seeded = seedBracket(
      ["philosopher", "tactician", "scholar", "trickster"],
      rankings,
    );
    expect(seeded).toHaveLength(4);
  });

  it("breaks ties alphabetically for determinism", () => {
    const rankings = makeRankings([
      { id: "philosopher", winRate: 0.5, totalGames: 10 },
      { id: "tactician", winRate: 0.5, totalGames: 10 },
      { id: "scholar", winRate: 0.5, totalGames: 10 },
      { id: "trickster", winRate: 0.5, totalGames: 10 },
    ]);
    const seeded = seedBracket(
      ["philosopher", "tactician", "scholar", "trickster"],
      rankings,
    );
    // Alphabetical: philosopher < scholar < tactician < trickster
    expect(seeded).toEqual(["philosopher", "scholar", "tactician", "trickster"]);
  });

  it("throws for non-4 archetypes", () => {
    expect(() =>
      seedBracket(["philosopher", "tactician", "scholar"] as ArchetypeId[], []),
    ).toThrow("exactly 4");
  });
});

// === createTournamentState ===

describe("createTournamentState", () => {
  it("creates initial state with semi1 as current match", () => {
    const state = makeTournament();
    expect(state.phase).toBe("playing");
    expect(state.currentMatch).toBe("semi1");
    expect(state.placements).toBeNull();
  });

  it("seeds bracket #1 vs #4, #2 vs #3", () => {
    const config = makeConfig(["philosopher", "tactician", "scholar", "trickster"]);
    const state = createTournamentState(config);
    // Semi 1: seed1 vs seed4
    expect(state.matches.semi1.red).toBe("philosopher");
    expect(state.matches.semi1.black).toBe("trickster");
    // Semi 2: seed2 vs seed3
    expect(state.matches.semi2.red).toBe("tactician");
    expect(state.matches.semi2.black).toBe("scholar");
  });

  it("creates all matches with pending status", () => {
    const state = makeTournament();
    expect(state.matches.semi1.status).toBe("pending");
    expect(state.matches.semi2.status).toBe("pending");
    expect(state.matches.final.status).toBe("pending");
  });
});

// === getNextMatchId ===

describe("getNextMatchId", () => {
  it("semi1 → semi2", () => expect(getNextMatchId("semi1")).toBe("semi2"));
  it("semi2 → final", () => expect(getNextMatchId("semi2")).toBe("final"));
  it("final → null", () => expect(getNextMatchId("final")).toBeNull());
});

// === getNextPhase ===

describe("getNextPhase", () => {
  it("semi1 → between_matches", () => expect(getNextPhase("semi1")).toBe("between_matches"));
  it("semi2 → between_matches", () => expect(getNextPhase("semi2")).toBe("between_matches"));
  it("final → champion", () => expect(getNextPhase("final")).toBe("champion"));
});

// === resolveMatchResult ===

describe("resolveMatchResult", () => {
  it("resolves decisive red win", () => {
    const state = makeTournament();
    const match = state.matches.semi1;
    const resolved = resolveMatchResult(match, "red", "checkmate", 45);
    expect(resolved.status).toBe("complete");
    expect(resolved.result?.winner).toBe("philosopher");
    expect(resolved.result?.loser).toBe("trickster");
    expect(resolved.result?.reason).toBe("checkmate");
    expect(resolved.result?.moveCount).toBe(45);
    expect(resolved.result?.wasRematch).toBe(false);
  });

  it("resolves decisive black win", () => {
    const state = makeTournament();
    const match = state.matches.semi1;
    const resolved = resolveMatchResult(match, "black", "checkmate", 30);
    expect(resolved.result?.winner).toBe("trickster");
    expect(resolved.result?.loser).toBe("philosopher");
  });

  it("first draw → draw_rematch", () => {
    const state = makeTournament();
    const match = state.matches.semi1;
    const resolved = resolveMatchResult(match, "draw", "stalemate", 200);
    expect(resolved.status).toBe("draw_rematch");
    expect(resolved.drawCount).toBe(1);
    expect(resolved.result).toBeNull();
  });

  it("second draw → coin_flip", () => {
    const state = makeTournament();
    let match = state.matches.semi1;
    match = resolveMatchResult(match, "draw", "stalemate", 200);
    const resolved = resolveMatchResult(match, "draw", "stalemate", 200);
    expect(resolved.status).toBe("coin_flip");
    expect(resolved.drawCount).toBe(2);
  });

  it("marks wasRematch when drawCount > 0", () => {
    const state = makeTournament();
    let match = state.matches.semi1;
    match = { ...resolveMatchResult(match, "draw", "stalemate", 200), status: "playing" };
    const resolved = resolveMatchResult(match, "red", "checkmate", 35);
    expect(resolved.result?.wasRematch).toBe(true);
  });
});

// === Coin Flip ===

describe("resolveCoinFlip", () => {
  it("returns one of the two archetypes", () => {
    const state = makeTournament();
    const match = state.matches.semi1;
    const flip = resolveCoinFlip(match);
    expect([match.red, match.black]).toContain(flip.winner);
    expect(flip.matchId).toBe("semi1");
  });
});

describe("applyCoinFlipResult", () => {
  it("completes match with coin_flip reason", () => {
    const state = makeTournament();
    const match = state.matches.semi1;
    const completed = applyCoinFlipResult(match, "philosopher");
    expect(completed.status).toBe("complete");
    expect(completed.result?.winner).toBe("philosopher");
    expect(completed.result?.loser).toBe("trickster");
    expect(completed.result?.reason).toBe("coin_flip");
    expect(completed.result?.wasRematch).toBe(true);
  });
});

// === advanceTournament ===

describe("advanceTournament", () => {
  it("advances from semi1 to between_matches (semi2 next)", () => {
    let state = makeTournament();
    state.matches.semi1 = resolveMatchResult(
      state.matches.semi1,
      "red",
      "checkmate",
      40,
    );
    const advanced = advanceTournament(state);
    expect(advanced.phase).toBe("between_matches");
    expect(advanced.currentMatch).toBe("semi2");
  });

  it("advances from semi2 to between_matches (final next) and populates final", () => {
    let state = makeTournament();
    // Complete semi1
    state.matches.semi1 = resolveMatchResult(state.matches.semi1, "red", "checkmate", 40);
    state = advanceTournament(state);
    // Complete semi2
    state.currentMatch = "semi2";
    state.matches.semi2 = resolveMatchResult(state.matches.semi2, "black", "checkmate", 35);
    const advanced = advanceTournament(state);
    expect(advanced.phase).toBe("between_matches");
    expect(advanced.currentMatch).toBe("final");
    // Final should have semi1 winner (red=philosopher) vs semi2 winner (black=scholar)
    expect(advanced.matches.final.red).toBe("philosopher");
    expect(advanced.matches.final.black).toBe("scholar");
  });

  it("advances from final to champion with placements", () => {
    let state = makeTournament();
    // Complete semi1: philosopher beats trickster
    state.matches.semi1 = resolveMatchResult(state.matches.semi1, "red", "checkmate", 40);
    state = advanceTournament(state);
    // Complete semi2: scholar beats tactician
    state.currentMatch = "semi2";
    state.matches.semi2 = resolveMatchResult(state.matches.semi2, "black", "checkmate", 35);
    state = advanceTournament(state);
    // Update final with correct fighters
    state.currentMatch = "final";
    state.matches.final = resolveMatchResult(state.matches.final, "red", "checkmate", 50);
    const advanced = advanceTournament(state);
    expect(advanced.phase).toBe("champion");
    expect(advanced.currentMatch).toBeNull();
    // Placements: [champion, runner-up, semi1-loser, semi2-loser]
    expect(advanced.placements).toEqual([
      "philosopher", // champion (semi1 winner, beat in final)
      "scholar", // runner-up (semi2 winner, lost final)
      "trickster", // 3rd (lost semi1)
      "tactician", // 4th (lost semi2)
    ]);
  });
});

// === startCurrentMatch ===

describe("startCurrentMatch", () => {
  it("sets current match to playing", () => {
    const state = makeTournament();
    const started = startCurrentMatch(state);
    expect(started.phase).toBe("playing");
    expect(started.matches.semi1.status).toBe("playing");
  });

  it("is no-op when no current match", () => {
    const state = makeTournament();
    state.currentMatch = null;
    const result = startCurrentMatch(state);
    expect(result).toBe(state);
  });
});

// === localStorage Persistence ===

describe("localStorage persistence", () => {
  let storage: Map<string, string>;

  beforeEach(() => {
    storage = new Map();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    });
  });

  describe("tournament state", () => {
    it("saves and loads tournament state", () => {
      const state = makeTournament();
      saveTournamentState(state);
      const loaded = loadTournamentState();
      expect(loaded).not.toBeNull();
      expect(loaded?.phase).toBe("playing");
      expect(loaded?.currentMatch).toBe("semi1");
    });

    it("returns null when no saved state", () => {
      expect(loadTournamentState()).toBeNull();
    });

    it("returns null for invalid JSON", () => {
      storage.set("xiangqi-clash-tournament-state", "{invalid");
      expect(loadTournamentState()).toBeNull();
    });

    it("returns null for missing required fields", () => {
      storage.set("xiangqi-clash-tournament-state", JSON.stringify({ foo: "bar" }));
      expect(loadTournamentState()).toBeNull();
    });

    it("clears saved state", () => {
      const state = makeTournament();
      saveTournamentState(state);
      clearTournamentState();
      expect(loadTournamentState()).toBeNull();
    });
  });

  describe("tournament prefs (SC #47)", () => {
    it("saves and loads preferences", () => {
      saveTournamentPrefs({ difficulty: "challenging", speed: "fast" });
      const prefs = loadTournamentPrefs();
      expect(prefs?.difficulty).toBe("challenging");
      expect(prefs?.speed).toBe("fast");
    });

    it("returns null when no saved prefs", () => {
      expect(loadTournamentPrefs()).toBeNull();
    });
  });

  describe("stale tournament cleanup (SC #35)", () => {
    it("rejects tournament state older than 24 hours", () => {
      const state = makeTournament();
      saveTournamentState(state);
      // Loaded state should have savedAt set
      const loaded = loadTournamentState();
      expect(loaded).not.toBeNull();

      // Now manually set savedAt to 25 hours ago
      const raw = storage.get("xiangqi-clash-tournament-state")!;
      const parsed = JSON.parse(raw);
      parsed.savedAt = Date.now() - TOURNAMENT_STALE_MS - 1000;
      storage.set("xiangqi-clash-tournament-state", JSON.stringify(parsed));

      expect(loadTournamentState()).toBeNull();
    });

    it("accepts tournament state within 24 hours", () => {
      const state = makeTournament();
      saveTournamentState(state);
      // Should be fresh (just saved)
      expect(loadTournamentState()).not.toBeNull();
    });

    it("saveTournamentState stamps savedAt", () => {
      const state = makeTournament();
      const before = Date.now();
      saveTournamentState(state);
      const raw = storage.get("xiangqi-clash-tournament-state")!;
      const parsed = JSON.parse(raw);
      expect(typeof parsed.savedAt).toBe("number");
      expect(parsed.savedAt).toBeGreaterThanOrEqual(before);
    });

    it("clears stale state from localStorage", () => {
      const state = makeTournament();
      saveTournamentState(state);
      const raw = storage.get("xiangqi-clash-tournament-state")!;
      const parsed = JSON.parse(raw);
      parsed.savedAt = Date.now() - TOURNAMENT_STALE_MS - 1000;
      storage.set("xiangqi-clash-tournament-state", JSON.stringify(parsed));

      loadTournamentState(); // Should auto-clear
      expect(storage.has("xiangqi-clash-tournament-state")).toBe(false);
    });

    it("accepts state without savedAt (legacy backwards compat)", () => {
      const state = makeTournament();
      // Manually store without savedAt (simulating old format)
      storage.set("xiangqi-clash-tournament-state", JSON.stringify(state));
      expect(loadTournamentState()).not.toBeNull();
    });
  });
});
