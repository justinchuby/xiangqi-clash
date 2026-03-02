/**
 * Tests for Phase 6 human-awareness prompt templates.
 *
 * Verifies: buildHumanAwarenessBlock, buildSystemPrompt with human options,
 * buildCommentaryPrompt with isHumanMove, second-person address.
 */

import { describe, it, expect } from "vitest";
import {
  buildSystemPrompt,
  buildCommentaryPrompt,
  buildHumanAwarenessBlock,
} from "../prompt-templates";
import { ARCHETYPE_IDS, type ArchetypeId } from "../archetype-roster";

describe("buildHumanAwarenessBlock", () => {
  it("includes core human-awareness instructions", () => {
    const block = buildHumanAwarenessBlock();
    expect(block).toContain("HUMAN opponent");
    expect(block).toContain("use 'you' and 'your'");
    expect(block).toContain("not 'my opponent.'");
    expect(block).toContain("humans are unpredictable");
    expect(block).toContain("deliberation is visible");
  });

  it("includes human_opponent XML tags", () => {
    const block = buildHumanAwarenessBlock();
    expect(block).toContain("<human_opponent>");
    expect(block).toContain("</human_opponent>");
  });

  it("includes human archetype name and seal when provided", () => {
    const block = buildHumanAwarenessBlock("philosopher");
    expect(block).toContain("The Philosopher");
    expect(block).toContain("智");
    expect(block).toContain("Reference this in your commentary");
  });

  it("includes tactician archetype when specified", () => {
    const block = buildHumanAwarenessBlock("tactician");
    expect(block).toContain("The Tactician");
    expect(block).toContain("勇");
  });

  it("omits archetype line when no archetype provided", () => {
    const block = buildHumanAwarenessBlock();
    expect(block).not.toContain("identifies as");
    expect(block).not.toContain("Reference this");
  });

  it("omits archetype line for invalid archetype ID", () => {
    const block = buildHumanAwarenessBlock("invalid_archetype");
    expect(block).not.toContain("identifies as");
  });

  it("works for all valid archetype IDs", () => {
    for (const id of ARCHETYPE_IDS) {
      const block = buildHumanAwarenessBlock(id);
      expect(block).toContain("identifies as");
    }
  });
});

describe("buildSystemPrompt with human-awareness options", () => {
  it("includes human-awareness block when isHumanOpponent is true", () => {
    const prompt = buildSystemPrompt("Strike fast!", "red", "tactician", {
      isHumanOpponent: true,
    });
    expect(prompt).toContain("<human_opponent>");
    expect(prompt).toContain("HUMAN opponent");
    expect(prompt).toContain("</human_opponent>");
  });

  it("omits human-awareness block when isHumanOpponent is false", () => {
    const prompt = buildSystemPrompt("Strike fast!", "red", "tactician", {
      isHumanOpponent: false,
    });
    expect(prompt).not.toContain("<human_opponent>");
    expect(prompt).not.toContain("HUMAN opponent");
  });

  it("omits human-awareness block when no options provided", () => {
    const prompt = buildSystemPrompt("Strike fast!", "red", "tactician");
    expect(prompt).not.toContain("<human_opponent>");
  });

  it("includes human archetype in awareness block", () => {
    const prompt = buildSystemPrompt("Patience.", "black", "scholar", {
      isHumanOpponent: true,
      humanArchetypeId: "philosopher",
    });
    expect(prompt).toContain("The Philosopher");
    expect(prompt).toContain("智");
  });

  it("still includes AI archetype profile alongside human-awareness", () => {
    const prompt = buildSystemPrompt("Attack!", "red", "tactician", {
      isHumanOpponent: true,
      humanArchetypeId: "scholar",
    });
    // AI's own archetype
    expect(prompt).toContain("The Tactician");
    expect(prompt).toContain("PLAY STYLE");
    // Human awareness
    expect(prompt).toContain("HUMAN opponent");
    expect(prompt).toContain("The Scholar");
  });

  it("still includes personality and motto sections", () => {
    const prompt = buildSystemPrompt("My motto!", "red", undefined, {
      isHumanOpponent: true,
    });
    expect(prompt).toContain("<personality>");
    expect(prompt).toContain("My motto!");
    expect(prompt).toContain("</personality>");
  });

  it("does not inject human archetype when isHumanOpponent is false", () => {
    const prompt = buildSystemPrompt("test", "red", "tactician", {
      isHumanOpponent: false,
      humanArchetypeId: "philosopher",
    });
    expect(prompt).not.toContain("The Philosopher (智)");
    expect(prompt).not.toContain("identifies as");
  });

  it("preserves backward compatibility — no options = same as before", () => {
    const withoutOptions = buildSystemPrompt("motto", "red", "general");
    const withFalseOption = buildSystemPrompt("motto", "red", "general", {
      isHumanOpponent: false,
    });
    // Both should NOT contain human-awareness
    expect(withoutOptions).not.toContain("<human_opponent>");
    expect(withFalseOption).not.toContain("<human_opponent>");
    // Both should contain the same core structure
    expect(withoutOptions).toContain("The General");
    expect(withFalseOption).toContain("The General");
  });
});

describe("buildCommentaryPrompt with isHumanMove", () => {
  const baseFen = "rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w";

  it("uses second-person address for human moves", () => {
    const prompt = buildCommentaryPrompt(
      "h2e2", baseFen, 5, false, false,
      undefined, undefined, undefined,
      { isHumanMove: true },
    );
    expect(prompt).toContain("human opponent");
    expect(prompt).toContain("HUMAN player");
    expect(prompt).toContain("you/your");
  });

  it("uses standard third-person for AI moves (default)", () => {
    const prompt = buildCommentaryPrompt(
      "h2e2", baseFen, 5, false, false,
    );
    expect(prompt).toContain("Your opponent");
    expect(prompt).not.toContain("HUMAN player");
  });

  it("uses standard third-person when isHumanMove is false", () => {
    const prompt = buildCommentaryPrompt(
      "h2e2", baseFen, 5, false, false,
      undefined, undefined, undefined,
      { isHumanMove: false },
    );
    expect(prompt).not.toContain("HUMAN player");
  });

  it("adjusts check context for human moves", () => {
    const prompt = buildCommentaryPrompt(
      "h2e2", baseFen, 5, false, true,
      undefined, undefined, undefined,
      { isHumanMove: true },
    );
    expect(prompt).toContain("put you in check");
  });

  it("uses standard check phrasing for AI moves", () => {
    const prompt = buildCommentaryPrompt(
      "h2e2", baseFen, 5, false, true,
    );
    expect(prompt).toContain("put the opponent in check");
  });

  it("includes quality context for human moves", () => {
    const prompt = buildCommentaryPrompt(
      "h2e2", baseFen, 5, true, false,
      "Chariot", "brilliant", 150,
      { isHumanMove: true },
    );
    expect(prompt).toContain("brilliant");
    expect(prompt).toContain("+150cp");
    expect(prompt).toContain("HUMAN player");
  });

  it("includes capture context for human moves", () => {
    const prompt = buildCommentaryPrompt(
      "h2e2", baseFen, 5, true, false,
      "Cannon", undefined, undefined,
      { isHumanMove: true },
    );
    expect(prompt).toContain("captured a Cannon");
  });
});
