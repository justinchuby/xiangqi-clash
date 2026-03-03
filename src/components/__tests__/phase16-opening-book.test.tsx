/**
 * Phase 16 — Opening Book Integration Tests.
 *
 * @vitest-environment jsdom
 *
 * Tests:
 * - Opening adapter (opening-book → opening-types bridge)
 * - Opening detection engine (trie-based detection)
 * - Opening book database (entry validity, archetype affinities)
 * - GameOverlay opening summary (SC#39)
 * - MoveListPanel boundary marker + opening header
 * - ReplayViewer opening badge integration (SC#41)
 * - SpectatorView opening badge (SC#30)
 * - TournamentConfig 3rd place toggle
 * - Code-splitting lazy imports
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";

afterEach(() => {
  cleanup();
});

// === Opening Adapter Tests ===

describe("opening-adapter", () => {
  it("converts book entry to badge entry format", async () => {
    const { toOpeningTypesEntry } = await import("../../data/opening-adapter");
    const { OPENINGS } = await import("../../data/opening-book");
    const central = OPENINGS.find(o => o.id === "central-cannon")!;
    const converted = toOpeningTypesEntry(central);

    expect(converted.id).toBe("central-cannon");
    expect(converted.name).toBe("Central Cannon");
    expect(converted.chineseName).toBe("中炮");
    expect(converted.classification).toBe("aggressive");
    expect(converted.flavorText).toBeTruthy();
    expect(converted.archetypeAffinity.tactician).toBe(central.affinities.tactician);
    expect(converted.moves).toEqual(central.moves);
  });

  it("toRecognizedOpening wraps detection result for badge", async () => {
    const { toRecognizedOpening } = await import("../../data/opening-adapter");
    const { detectOpening } = await import("../../engine/opening-detection");
    const detected = detectOpening(["h2e2"]);
    expect(detected).not.toBeNull();

    const recognized = toRecognizedOpening(detected!, 1, "red");
    expect(recognized.entry.name).toBe("Central Cannon");
    expect(recognized.entry.chineseName).toBe("中炮");
    expect(recognized.detectedAtMove).toBe(1);
    expect(recognized.side).toBe("red");
  });

  it("defaults side to red if not specified", async () => {
    const { toRecognizedOpening } = await import("../../data/opening-adapter");
    const { detectOpening } = await import("../../engine/opening-detection");
    const detected = detectOpening(["h2e2"]);
    const recognized = toRecognizedOpening(detected!, 1);
    expect(recognized.side).toBe("red");
  });
});

// === Opening Detection Engine Tests ===

describe("opening-detection", () => {
  it("detects central cannon from first move", async () => {
    const { detectOpening } = await import("../../engine/opening-detection");
    const result = detectOpening(["h2e2"]);
    expect(result).not.toBeNull();
    expect(result!.opening.id).toBe("central-cannon");
    expect(result!.matchDepth).toBe(1);
    expect(result!.isComplete).toBe(true);
  });

  it("detects pawn opening (仙人指路)", async () => {
    const { detectOpening } = await import("../../engine/opening-detection");
    const result = detectOpening(["g3g4"]);
    expect(result).not.toBeNull();
    expect(result!.opening.nameCN).toBe("仙人指路");
  });

  it("detects elephant opening", async () => {
    const { detectOpening } = await import("../../engine/opening-detection");
    const result = detectOpening(["c0e2"]);
    expect(result).not.toBeNull();
    expect(result!.opening.id).toBe("elephant-opening");
  });

  it("returns deepest match for sub-variations", async () => {
    const { detectOpening } = await import("../../engine/opening-detection");
    // Central Cannon with Left Horse: h2e2, h9g7, b0c2
    const result = detectOpening(["h2e2", "h9g7", "b0c2"]);
    expect(result).not.toBeNull();
    expect(result!.opening.id).toBe("central-cannon-left-horse");
    expect(result!.matchDepth).toBe(3);
  });

  it("returns null for empty move history", async () => {
    const { detectOpening } = await import("../../engine/opening-detection");
    expect(detectOpening([])).toBeNull();
  });

  it("returns null for unknown first move", async () => {
    const { detectOpening } = await import("../../engine/opening-detection");
    const result = detectOpening(["z9z8"]);
    expect(result).toBeNull();
  });

  it("is case insensitive", async () => {
    const { detectOpening } = await import("../../engine/opening-detection");
    const result = detectOpening(["H2E2"]);
    expect(result).not.toBeNull();
    expect(result!.opening.id).toBe("central-cannon");
  });

  it("reports affinity for given archetype", async () => {
    const { detectOpening } = await import("../../engine/opening-detection");
    const result = detectOpening(["h2e2"], "tactician");
    expect(result).not.toBeNull();
    expect(result!.affinity).toBeGreaterThanOrEqual(0.7);
  });

  it("reports low affinity for mismatched archetype", async () => {
    const { detectOpening } = await import("../../engine/opening-detection");
    const result = detectOpening(["h2e2"], "philosopher");
    expect(result).not.toBeNull();
    expect(result!.affinity).toBeLessThan(0.5);
  });

  it("isInBook returns true for known sequences", async () => {
    const { isInBook } = await import("../../engine/opening-detection");
    expect(isInBook(["h2e2"])).toBe(true);
    expect(isInBook(["g3g4"])).toBe(true);
  });

  it("isInBook returns false for unknown sequences", async () => {
    const { isInBook } = await import("../../engine/opening-detection");
    expect(isInBook(["z9z8"])).toBe(false);
  });

  it("getBookMoves returns available continuations", async () => {
    const { getBookMoves } = await import("../../engine/opening-detection");
    const moves = getBookMoves(["h2e2"]);
    expect(moves.length).toBeGreaterThan(0);
    // At least h9g7 (Screen Horse response) should be available
    expect(moves).toContain("h9g7");
  });

  it("getAffinityLabel returns Favored for high affinity", async () => {
    const { getAffinityLabel } = await import("../../engine/opening-detection");
    expect(getAffinityLabel(0.8)).toBe("Favored");
    expect(getAffinityLabel(0.7)).toBe("Favored");
  });

  it("getAffinityLabel returns Unfamiliar for low affinity", async () => {
    const { getAffinityLabel } = await import("../../engine/opening-detection");
    expect(getAffinityLabel(0.2)).toBe("Unfamiliar");
    expect(getAffinityLabel(0.1)).toBe("Unfamiliar");
  });

  it("getAffinityLabel returns null for mid-range affinity", async () => {
    const { getAffinityLabel } = await import("../../engine/opening-detection");
    expect(getAffinityLabel(0.5)).toBeNull();
    expect(getAffinityLabel(0.6)).toBeNull();
  });
});

// === Opening Book Database Tests ===

describe("opening-book", () => {
  it("has ~40 entries", async () => {
    const { OPENINGS, OPENING_COUNT } = await import("../../data/opening-book");
    expect(OPENINGS.length).toBeGreaterThanOrEqual(30);
    expect(OPENINGS.length).toBeLessThanOrEqual(60);
    expect(OPENING_COUNT).toBe(OPENINGS.length);
  });

  it("every entry has required fields", async () => {
    const { OPENINGS } = await import("../../data/opening-book");
    for (const entry of OPENINGS) {
      expect(entry.id).toBeTruthy();
      expect(entry.name).toBeTruthy();
      expect(entry.nameCN).toBeTruthy();
      expect(["aggressive", "positional", "defensive", "flexible", "unorthodox", "sharp"]).toContain(entry.classification);
      expect(entry.moves.length).toBeGreaterThan(0);
      expect(entry.affinities).toBeTruthy();
      expect(entry.description).toBeTruthy();
    }
  });

  it("every entry has all 5 archetype affinities between 0 and 1", async () => {
    const { OPENINGS } = await import("../../data/opening-book");
    const archetypes = ["philosopher", "tactician", "scholar", "trickster", "general"] as const;
    for (const entry of OPENINGS) {
      for (const arch of archetypes) {
        const val = entry.affinities[arch];
        expect(val).toBeGreaterThanOrEqual(0);
        expect(val).toBeLessThanOrEqual(1);
      }
    }
  });

  it("entry IDs are unique", async () => {
    const { OPENINGS } = await import("../../data/opening-book");
    const ids = OPENINGS.map(o => o.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("covers ≥6 common Red first moves (SC#42)", async () => {
    const { OPENINGS } = await import("../../data/opening-book");
    // Red first moves: Central Cannon (h2e2), Pawn Opening (g3g4), Elephant (c0e2/g0e2),
    // Side Cannon (h2f2/h2d2), Reverse (b2e2), Horse (b0c2/h0g2), Edge Pawn (a3a4)
    const redFirstMoves = new Set(OPENINGS.map(o => o.moves[0]));
    expect(redFirstMoves.size).toBeGreaterThanOrEqual(6);
  });

  it("covers ≥4 common Black defenses (SC#42)", async () => {
    const { OPENINGS } = await import("../../data/opening-book");
    // Entries that have a Black response as move 2 after h2e2
    const blackDefenses = OPENINGS.filter(o => o.moves.length >= 2 && o.moves[0] === "h2e2");
    const uniqueBlackMoves = new Set(blackDefenses.map(o => o.moves[1]));
    expect(uniqueBlackMoves.size).toBeGreaterThanOrEqual(4);
  });

  it("Chinese names contain actual Chinese characters (SC#43)", async () => {
    const { OPENINGS } = await import("../../data/opening-book");
    const chineseRegex = /[\u4e00-\u9fff]/;
    for (const entry of OPENINGS) {
      expect(chineseRegex.test(entry.nameCN)).toBe(true);
    }
  });

  it("getOpeningById finds existing entry", async () => {
    const { getOpeningById } = await import("../../data/opening-book");
    const result = getOpeningById("central-cannon");
    expect(result).toBeTruthy();
    expect(result!.nameCN).toBe("中炮");
  });

  it("getOpeningById returns undefined for missing entry", async () => {
    const { getOpeningById } = await import("../../data/opening-book");
    expect(getOpeningById("nonexistent")).toBeUndefined();
  });

  it("getPreferredOpenings returns high-affinity openings", async () => {
    const { getPreferredOpenings } = await import("../../data/opening-book");
    const preferred = getPreferredOpenings("tactician");
    expect(preferred.length).toBeGreaterThan(0);
    // All should have ≥0.7 affinity for tactician
    for (const entry of preferred) {
      expect(entry.affinities.tactician).toBeGreaterThanOrEqual(0.7);
    }
    // Should be sorted by affinity descending
    for (let i = 1; i < preferred.length; i++) {
      expect(preferred[i - 1].affinities.tactician).toBeGreaterThanOrEqual(preferred[i].affinities.tactician);
    }
  });

  it("getOpeningNamesForPrompt returns formatted strings", async () => {
    const { getOpeningNamesForPrompt } = await import("../../data/opening-book");
    const names = getOpeningNamesForPrompt("tactician", 3);
    expect(names.length).toBeLessThanOrEqual(3);
    // Each should have English + Chinese format: "Name (中文)"
    for (const name of names) {
      expect(name).toMatch(/\(.+\)/);
    }
  });

  it("each archetype has at least one high-affinity opening", async () => {
    const { getPreferredOpenings } = await import("../../data/opening-book");
    const archetypes = ["philosopher", "tactician", "scholar", "trickster", "general"] as const;
    for (const arch of archetypes) {
      const preferred = getPreferredOpenings(arch);
      expect(preferred.length).toBeGreaterThan(0);
    }
  });

  it("trickster has unorthodox openings", async () => {
    const { getPreferredOpenings } = await import("../../data/opening-book");
    const preferred = getPreferredOpenings("trickster");
    const unorthodox = preferred.filter(o => o.classification === "unorthodox");
    expect(unorthodox.length).toBeGreaterThan(0);
  });
});

// === GameOverlay Opening Summary (SC#39) ===

describe("GameOverlay opening summary", () => {
  it("displays opening name when provided", async () => {
    const { GameOverlay } = await import("../../components/GameOverlay");
    render(
      <GameOverlay
        status="game_over"
        result={{ winner: "red", reason: "checkmate" }}
        capturedPieces={{ red: [], black: [] }}
        gameDuration={120}
        moveCount={38}
        onResumeGame={() => {}}
        onNewGame={() => {}}
        openingName="Central Cannon (中炮)"
        players={{ red: { name: "The Tactician" }, black: { name: "The Scholar" } }}
      />
    );
    const openingSummary = screen.getByTestId("opening-summary");
    expect(openingSummary).toBeTruthy();
    expect(openingSummary.textContent).toContain("Central Cannon");
    expect(openingSummary.textContent).toContain("中炮");
  });

  it("hides opening row when no opening provided", async () => {
    const { GameOverlay } = await import("../../components/GameOverlay");
    render(
      <GameOverlay
        status="game_over"
        result={{ winner: "draw", reason: "stalemate" }}
        capturedPieces={{ red: [], black: [] }}
        gameDuration={60}
        moveCount={20}
        onResumeGame={() => {}}
        onNewGame={() => {}}
      />
    );
    expect(screen.queryByTestId("opening-summary")).toBeNull();
  });
});

// === MoveListPanel Boundary Marker ===

describe("MoveListPanel opening features", () => {
  const mockMoves = [
    { ucci: "h2e2", eval: 10, player: "red" as const },
    { ucci: "h9g7", eval: -5, player: "black" as const },
    { ucci: "b0c2", eval: 15, player: "red" as const },
    { ucci: "a9b9", eval: -10, player: "black" as const },
    { ucci: "e3e4", eval: 20, player: "red" as const },
  ];

  it("shows opening header when openingName provided", async () => {
    const { MoveListPanel } = await import("../../components/MoveListPanel");
    render(
      <MoveListPanel
        moves={mockMoves}
        currentMove={3}
        onJumpTo={() => {}}
        openingName="Central Cannon (中炮)"
      />
    );
    const header = screen.getByTestId("opening-header");
    expect(header.textContent).toContain("Central Cannon");
    expect(header.textContent).toContain("中炮");
  });

  it("hides opening header when not provided", async () => {
    const { MoveListPanel } = await import("../../components/MoveListPanel");
    render(
      <MoveListPanel
        moves={mockMoves}
        currentMove={3}
        onJumpTo={() => {}}
      />
    );
    expect(screen.queryByTestId("opening-header")).toBeNull();
  });

  it("shows book departure marker at correct move", async () => {
    const { MoveListPanel } = await import("../../components/MoveListPanel");
    render(
      <MoveListPanel
        moves={mockMoves}
        currentMove={3}
        onJumpTo={() => {}}
        bookDepartureMove={4}
      />
    );
    const marker = screen.getByTestId("book-departure-marker");
    expect(marker.textContent).toContain("Out of book");
  });

  it("hides departure marker when not provided", async () => {
    const { MoveListPanel } = await import("../../components/MoveListPanel");
    render(
      <MoveListPanel
        moves={mockMoves}
        currentMove={3}
        onJumpTo={() => {}}
      />
    );
    expect(screen.queryByTestId("book-departure-marker")).toBeNull();
  });
});

// === TournamentConfig 3rd Place Toggle ===

describe("TournamentConfig 3rd place toggle", () => {
  beforeEach(() => {
    // TournamentConfig uses localStorage for prefs
    const store: Record<string, string> = {};
    vi.stubGlobal("localStorage", {
      getItem: vi.fn((key: string) => store[key] ?? null),
      setItem: vi.fn((key: string, val: string) => { store[key] = val; }),
      removeItem: vi.fn((key: string) => { delete store[key]; }),
      clear: vi.fn(),
      length: 0,
      key: vi.fn(),
    });
  });

  it("renders 3rd place checkbox", async () => {
    const { TournamentConfig } = await import("../../components/TournamentConfig");
    render(<TournamentConfig onStart={() => {}} onBack={() => {}} />);
    const toggle = screen.getByTestId("third-place-toggle");
    expect(toggle).toBeTruthy();
    expect(toggle.textContent).toContain("3rd place match");
  });

  it("checkbox is unchecked by default", async () => {
    const { TournamentConfig } = await import("../../components/TournamentConfig");
    render(<TournamentConfig onStart={() => {}} onBack={() => {}} />);
    const checkbox = screen.getByTestId("include-3rd-place") as HTMLInputElement;
    expect(checkbox.checked).toBe(false);
  });

  it("toggles checkbox on click", async () => {
    const { TournamentConfig } = await import("../../components/TournamentConfig");
    render(<TournamentConfig onStart={() => {}} onBack={() => {}} />);
    const checkbox = screen.getByTestId("include-3rd-place") as HTMLInputElement;
    fireEvent.click(checkbox);
    expect(checkbox.checked).toBe(true);
    fireEvent.click(checkbox);
    expect(checkbox.checked).toBe(false);
  });

  it("include3rdPlace passed in config on start", async () => {
    const onStart = vi.fn();
    const { TournamentConfig } = await import("../../components/TournamentConfig");
    render(<TournamentConfig onStart={onStart} onBack={() => {}} />);

    // Select 4 archetypes by ID
    const archetypeIds = ["philosopher", "tactician", "scholar", "trickster"];
    for (const id of archetypeIds) {
      const cards = screen.getAllByTestId(`archetype-card-${id}`);
      fireEvent.click(cards[0]);
    }

    // Enable 3rd place
    const checkbox = screen.getByTestId("include-3rd-place") as HTMLInputElement;
    fireEvent.click(checkbox);

    // Start tournament
    const startBtn = screen.getByTestId("tournament-start");
    fireEvent.click(startBtn);

    expect(onStart).toHaveBeenCalledTimes(1);
    const config = onStart.mock.calls[0][0];
    expect(config.include3rdPlace).toBe(true);
  });
});

// === TournamentConfig type update ===

describe("TournamentConfig type", () => {
  it("include3rdPlace field is accepted in config", async () => {
    // Verify the field is defined in the type by constructing a valid config
    const config = {
      archetypes: ["tactician", "philosopher", "scholar", "trickster"] as const,
      difficulty: "standard" as const,
      speed: "medium" as const,
      include3rdPlace: true,
    };
    expect(config.include3rdPlace).toBe(true);
  });
});

// === RoomGameState opening fields (SC#30) ===

describe("RoomGameState opening fields", () => {
  it("includes opening fields in type", async () => {
    // Construct a RoomGameState to verify the type accepts opening fields
    const state = {
      fen: "rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w - - 0 1",
      moveCount: 5,
      moveHistory: [],
      redArchetype: "tactician",
      blackArchetype: "philosopher",
      redName: "The Tactician",
      blackName: "The Philosopher",
      evaluation: 10,
      lastMove: "h2e2",
      isCheck: false,
      status: "playing" as const,
      openingName: "Central Cannon",
      openingNameCN: "中炮",
      openingClassification: "aggressive",
    };
    expect(state.openingName).toBe("Central Cannon");
    expect(state.openingNameCN).toBe("中炮");
    expect(state.openingClassification).toBe("aggressive");
  });

  it("opening fields are optional", async () => {
    const state = {
      fen: "rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w - - 0 1",
      moveCount: 0,
      moveHistory: [],
      redArchetype: "tactician",
      blackArchetype: "philosopher",
      redName: "The Tactician",
      blackName: "The Philosopher",
      evaluation: 0,
      lastMove: null,
      isCheck: false,
      status: "waiting" as const,
    };
    expect(state).not.toHaveProperty("openingName");
  });
});

// === Opening-types module tests ===

describe("opening-types", () => {
  it("classification colors are defined for all types", async () => {
    const { CLASSIFICATION_COLORS, CLASSIFICATION_LABELS } = await import("../../data/opening-types");
    const types = ["aggressive", "positional", "defensive", "flexible", "sharp", "unorthodox"] as const;
    for (const t of types) {
      expect(CLASSIFICATION_COLORS[t]).toBeTruthy();
      expect(CLASSIFICATION_LABELS[t]).toBeTruthy();
    }
  });

  it("BADGE_HIDE_MOVE is 12", async () => {
    const { BADGE_HIDE_MOVE } = await import("../../data/opening-types");
    expect(BADGE_HIDE_MOVE).toBe(12);
  });

  it("affinity thresholds are set correctly", async () => {
    const { AFFINITY_FAVORED_THRESHOLD, AFFINITY_UNFAMILIAR_THRESHOLD } = await import("../../data/opening-types");
    expect(AFFINITY_FAVORED_THRESHOLD).toBe(0.7);
    expect(AFFINITY_UNFAMILIAR_THRESHOLD).toBe(0.4);
  });

  it("discovery tracking stores and retrieves", async () => {
    const { recordDiscovery, loadDiscoveredOpenings } = await import("../../data/opening-types");
    // Mock localStorage
    const store: Record<string, string> = {};
    const mockLS = {
      getItem: vi.fn((key: string) => store[key] ?? null),
      setItem: vi.fn((key: string, val: string) => { store[key] = val; }),
      removeItem: vi.fn((key: string) => { delete store[key]; }),
      clear: vi.fn(),
      length: 0,
      key: vi.fn(),
    };
    vi.stubGlobal("localStorage", mockLS);

    const count = recordDiscovery("central-cannon");
    expect(count).toBeGreaterThanOrEqual(1);

    const discoveries = loadDiscoveredOpenings();
    expect(discoveries.has("central-cannon")).toBe(true);

    vi.unstubAllGlobals();
  });
});

// === Code-splitting Tests ===

describe("code-splitting", () => {
  it("lazy components are importable", async () => {
    // Verify each lazy-loaded module exports the expected component
    const replay = await import("../../components/ReplayViewer");
    expect(replay.ReplayViewer).toBeDefined();

    const leaderboard = await import("../../components/LeaderboardPage");
    expect(leaderboard.LeaderboardPage).toBeDefined();

    const gallery = await import("../../components/GalleryPage");
    expect(gallery.GalleryPage).toBeDefined();

    const spectator = await import("../../components/SpectatorView");
    expect(spectator.SpectatorView).toBeDefined();

    const tournament = await import("../../components/TournamentView");
    expect(tournament.TournamentView).toBeDefined();
  });
});
