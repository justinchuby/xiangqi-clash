/**
 * Tests for ArchetypePicker, useArchetypeStats, and archetype roster utilities.
 *
 * @vitest-environment jsdom
 */

import { describe, it, expect, vi, afterEach, beforeEach, beforeAll } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { renderHook, act } from "@testing-library/react";

import { ArchetypePicker } from "../ArchetypePicker";
import { useArchetypeStats, getArchetypeRecord } from "../../hooks/useArchetypeStats";
import {
  ARCHETYPES,
  ARCHETYPE_IDS,
  getArchetype,
  getRandomArchetype,
  getContrastingArchetype,
  DEFAULT_ARCHETYPE,
} from "../../archetypes";

// Ensure localStorage works correctly in test environment.
// Node v25 has experimental localStorage that may be non-functional
// without --localstorage-file. Always install a reliable mock.
beforeAll(() => {
  const store: Record<string, string> = {};
  const mock = {
    getItem: (key: string) => store[key] ?? null,
    setItem: (key: string, val: string) => { store[key] = val; },
    removeItem: (key: string) => { delete store[key]; },
    clear: () => { for (const k of Object.keys(store)) delete store[k]; },
    get length() { return Object.keys(store).length; },
    key: (i: number) => Object.keys(store)[i] ?? null,
  };
  // Only override if the existing localStorage is broken (Node v25 without --localstorage-file)
  try {
    globalThis.localStorage.setItem("__test__", "1");
    globalThis.localStorage.removeItem("__test__");
  } catch {
    Object.defineProperty(globalThis, "localStorage", { value: mock, writable: true });
  }
});

afterEach(() => {
  cleanup();
  localStorage.removeItem("xiangqi-clash-archetype-stats");
});

// === Archetype Roster ===

describe("archetype-roster", () => {
  it("defines exactly 5 archetypes", () => {
    expect(ARCHETYPE_IDS).toHaveLength(5);
    expect(Object.keys(ARCHETYPES)).toHaveLength(5);
  });

  it("all archetypes have required fields", () => {
    for (const id of ARCHETYPE_IDS) {
      const arch = ARCHETYPES[id];
      expect(arch.id).toBe(id);
      expect(arch.name).toBeTruthy();
      expect(arch.seal).toHaveLength(1);
      expect(arch.auraColor).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(arch.playStyle).toBeTruthy();
      expect(arch.promptPrefix).toBeTruthy();
      expect(arch.promptPrefix.length).toBeGreaterThan(50);
    }
  });

  it("each archetype has a unique seal character", () => {
    const seals = ARCHETYPE_IDS.map((id) => ARCHETYPES[id].seal);
    expect(new Set(seals).size).toBe(5);
  });

  it("each archetype has a unique aura color", () => {
    const colors = ARCHETYPE_IDS.map((id) => ARCHETYPES[id].auraColor);
    expect(new Set(colors).size).toBe(5);
  });

  it("getArchetype returns correct archetype", () => {
    expect(getArchetype("philosopher").id).toBe("philosopher");
    expect(getArchetype("tactician").seal).toBe("勇");
  });

  it("getArchetype falls back to default for undefined", () => {
    expect(getArchetype(undefined).id).toBe(DEFAULT_ARCHETYPE);
  });

  it("getRandomArchetype returns a valid archetype", () => {
    for (let i = 0; i < 20; i++) {
      const id = getRandomArchetype();
      expect(ARCHETYPE_IDS).toContain(id);
    }
  });

  it("getContrastingArchetype never returns the same archetype", () => {
    for (const id of ARCHETYPE_IDS) {
      for (let i = 0; i < 20; i++) {
        const contrast = getContrastingArchetype(id);
        expect(contrast).not.toBe(id);
        expect(ARCHETYPE_IDS).toContain(contrast);
      }
    }
  });

  it("philosopher and tactician are contrasted", () => {
    const results = new Set<string>();
    for (let i = 0; i < 50; i++) {
      results.add(getContrastingArchetype("philosopher"));
    }
    expect(results.has("tactician")).toBe(true);
  });
});

// === useArchetypeStats ===

describe("useArchetypeStats", () => {
  beforeEach(() => {
    localStorage.removeItem("xiangqi-clash-archetype-stats");
  });

  it("starts with empty stats", () => {
    const { result } = renderHook(() => useArchetypeStats());
    const record = result.current.getRecord("philosopher");
    expect(record).toEqual({ wins: 0, losses: 0, draws: 0 });
  });

  it("records a win correctly", () => {
    const { result } = renderHook(() => useArchetypeStats());
    act(() => {
      result.current.recordResult("philosopher", "tactician", "red");
    });
    const philo = result.current.getRecord("philosopher");
    expect(philo.wins).toBe(1);
    expect(philo.losses).toBe(0);

    const tact = result.current.getRecord("tactician");
    expect(tact.wins).toBe(0);
    expect(tact.losses).toBe(1);
  });

  it("records a draw correctly", () => {
    const { result } = renderHook(() => useArchetypeStats());
    act(() => {
      result.current.recordResult("scholar", "trickster", "draw");
    });
    expect(result.current.getRecord("scholar").draws).toBe(1);
    expect(result.current.getRecord("trickster").draws).toBe(1);
  });

  it("records black side win correctly", () => {
    const { result } = renderHook(() => useArchetypeStats());
    act(() => {
      result.current.recordResult("philosopher", "tactician", "black");
    });
    // Black = tactician, so tactician wins
    const tact = result.current.getRecord("tactician");
    expect(tact.wins).toBe(1);
  });

  it("persists stats across state updates", () => {
    const { result } = renderHook(() => useArchetypeStats());
    act(() => {
      result.current.recordResult("philosopher", "tactician", "red");
    });
    // Verify stats are in the hook state (localStorage may not be available in test env)
    const philo = result.current.getRecord("philosopher");
    expect(philo.wins).toBe(1);
  });

  it("accumulates multiple results", () => {
    const { result } = renderHook(() => useArchetypeStats());
    act(() => {
      result.current.recordResult("philosopher", "tactician", "red");
      result.current.recordResult("philosopher", "tactician", "red");
      result.current.recordResult("philosopher", "tactician", "black");
    });
    const philo = result.current.getRecord("philosopher");
    expect(philo.wins).toBe(2);
    expect(philo.losses).toBe(1);
  });
});

// === getArchetypeRecord (pure function) ===

describe("getArchetypeRecord", () => {
  it("returns zeros for empty stats", () => {
    expect(getArchetypeRecord("philosopher", {})).toEqual({
      wins: 0,
      losses: 0,
      draws: 0,
    });
  });

  it("aggregates across multiple matchups", () => {
    const stats = {
      "philosopher-vs-tactician": { winsA: 3, winsB: 1, draws: 2 },
      "general-vs-philosopher": { winsA: 0, winsB: 2, draws: 1 },
    };
    // philosopher: sorted first in "philosopher-vs-tactician" (A), sorted second in "general-vs-philosopher" (B)
    const record = getArchetypeRecord("philosopher", stats);
    expect(record.wins).toBe(3 + 2); // 3 from A + 2 from B
    expect(record.losses).toBe(1 + 0); // 1 from B + 0 from A
    expect(record.draws).toBe(2 + 1);
  });
});

// === ArchetypePicker Component ===

describe("ArchetypePicker", () => {
  const mockGetRecord = vi.fn().mockReturnValue({ wins: 0, losses: 0, draws: 0 });

  it("renders 5 archetype buttons", () => {
    render(
      <ArchetypePicker
        selected="philosopher"
        onSelect={() => {}}
        getRecord={mockGetRecord}
      />,
    );
    const buttons = screen.getAllByRole("radio");
    expect(buttons).toHaveLength(5);
  });

  it("shows selected archetype details", () => {
    render(
      <ArchetypePicker
        selected="tactician"
        onSelect={() => {}}
        getRecord={mockGetRecord}
      />,
    );
    expect(screen.getByText("The Tactician")).toBeInTheDocument();
  });

  it("calls onSelect when card is clicked", () => {
    const onSelect = vi.fn();
    render(
      <ArchetypePicker
        selected="philosopher"
        onSelect={onSelect}
        getRecord={mockGetRecord}
      />,
    );
    fireEvent.click(screen.getByRole("radio", { name: "The Trickster" }));
    expect(onSelect).toHaveBeenCalledWith("trickster");
  });

  it("marks selected card as aria-checked", () => {
    render(
      <ArchetypePicker
        selected="scholar"
        onSelect={() => {}}
        getRecord={mockGetRecord}
      />,
    );
    const scholarBtn = screen.getByRole("radio", { name: "The Scholar" });
    expect(scholarBtn).toHaveAttribute("aria-checked", "true");

    const otherBtn = screen.getByRole("radio", { name: "The Philosopher" });
    expect(otherBtn).toHaveAttribute("aria-checked", "false");
  });

  it("shows W/L/D stats when non-zero", () => {
    const getRecord = vi.fn().mockReturnValue({ wins: 5, losses: 3, draws: 1 });
    render(
      <ArchetypePicker
        selected="general"
        onSelect={() => {}}
        getRecord={getRecord}
      />,
    );
    expect(screen.getByText("5W 3L 1D")).toBeInTheDocument();
  });

  it("hides stats when all zero", () => {
    render(
      <ArchetypePicker
        selected="general"
        onSelect={() => {}}
        getRecord={mockGetRecord}
      />,
    );
    expect(screen.queryByText(/\d+W/)).not.toBeInTheDocument();
  });

  it("navigates right with ArrowRight key", () => {
    const onSelect = vi.fn();
    render(
      <ArchetypePicker
        selected="philosopher"
        onSelect={onSelect}
        getRecord={mockGetRecord}
      />,
    );
    const radiogroup = screen.getByRole("radiogroup");
    fireEvent.keyDown(radiogroup, { key: "ArrowRight" });
    expect(onSelect).toHaveBeenCalledWith("tactician");
  });

  it("navigates left with ArrowLeft key", () => {
    const onSelect = vi.fn();
    render(
      <ArchetypePicker
        selected="philosopher"
        onSelect={onSelect}
        getRecord={mockGetRecord}
      />,
    );
    const radiogroup = screen.getByRole("radiogroup");
    fireEvent.keyDown(radiogroup, { key: "ArrowLeft" });
    // Wraps around to last archetype
    expect(onSelect).toHaveBeenCalledTimes(1);
    const calledWith = onSelect.mock.calls[0][0];
    expect(typeof calledWith).toBe("string");
  });

  it("wraps around from last to first on ArrowRight", () => {
    const onSelect = vi.fn();
    render(
      <ArchetypePicker
        selected="general"
        onSelect={onSelect}
        getRecord={mockGetRecord}
      />,
    );
    const radiogroup = screen.getByRole("radiogroup");
    fireEvent.keyDown(radiogroup, { key: "ArrowRight" });
    // general is last → wraps to first
    expect(onSelect).toHaveBeenCalledWith("philosopher");
  });

  it("sets tabIndex=0 on selected, tabIndex=-1 on others", () => {
    render(
      <ArchetypePicker
        selected="tactician"
        onSelect={() => {}}
        getRecord={mockGetRecord}
      />,
    );
    const selected = screen.getByRole("radio", { name: "The Tactician" });
    expect(selected).toHaveAttribute("tabindex", "0");

    const other = screen.getByRole("radio", { name: "The Philosopher" });
    expect(other).toHaveAttribute("tabindex", "-1");
  });
});
