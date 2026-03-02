/**
 * Tests for ACP bridge — JSON parsing and move validation.
 *
 * Tests the parseJSONResponse function which is the critical parsing layer
 * between raw LLM output and typed game data. Tests cover:
 * - Valid JSON (direct parse)
 * - Markdown-wrapped JSON (code fences)
 * - JSON embedded in prose text
 * - Malformed/unparseable responses
 * - Different response schemas (move, commentary, rival motto)
 */

import { describe, it, expect } from "vitest";
import { parseJSONResponse } from "../acp-bridge";

describe("parseJSONResponse", () => {
  it("parses valid JSON directly", () => {
    const raw = '{"move":"h2e2","reasoning":"A bold opening","confidence":0.8,"commentary":"Let the battle begin!"}';
    const result = parseJSONResponse<{ move: string; reasoning: string; confidence: number; commentary: string }>(raw);
    expect(result).not.toBeNull();
    expect(result!.move).toBe("h2e2");
    expect(result!.reasoning).toBe("A bold opening");
    expect(result!.confidence).toBe(0.8);
    expect(result!.commentary).toBe("Let the battle begin!");
  });

  it("handles JSON wrapped in markdown json fences", () => {
    const raw = '```json\n{"move":"b0c2","confidence":0.6,"reasoning":"test","commentary":"ok"}\n```';
    const result = parseJSONResponse<{ move: string }>(raw);
    expect(result).not.toBeNull();
    expect(result!.move).toBe("b0c2");
  });

  it("handles JSON wrapped in plain code fences", () => {
    const raw = '```\n{"move":"b0c2","reasoning":"x","confidence":0.5,"commentary":"y"}\n```';
    const result = parseJSONResponse<{ move: string }>(raw);
    expect(result).not.toBeNull();
    expect(result!.move).toBe("b0c2");
  });

  it("extracts JSON from surrounding text", () => {
    const raw = 'Here is my response:\n{"move":"e3e4","reasoning":"solid","confidence":0.7,"commentary":"steady"}\nHope that helps!';
    const result = parseJSONResponse<{ move: string }>(raw);
    expect(result).not.toBeNull();
    expect(result!.move).toBe("e3e4");
  });

  it("returns null for completely unparseable text", () => {
    const result = parseJSONResponse<{ move: string }>("I choose to move my horse forward");
    expect(result).toBeNull();
  });

  it("returns null for empty string", () => {
    expect(parseJSONResponse("")).toBeNull();
  });

  it("returns null for malformed JSON", () => {
    expect(parseJSONResponse("{move: h2e2}")).toBeNull();
  });

  it("handles JSON with unicode characters", () => {
    const raw = '{"move":"h2e2","reasoning":"車走直線","confidence":0.9,"commentary":"大好棋！"}';
    const result = parseJSONResponse<{ move: string; commentary: string }>(raw);
    expect(result).not.toBeNull();
    expect(result!.commentary).toBe("大好棋！");
  });

  it("handles extra whitespace in JSON", () => {
    const raw = `{
      "move": "h2e2",
      "reasoning": "thinking...",
      "confidence": 0.75,
      "commentary": "done"
    }`;
    const result = parseJSONResponse<{ move: string; confidence: number }>(raw);
    expect(result).not.toBeNull();
    expect(result!.confidence).toBe(0.75);
  });

  it("handles rival motto response format", () => {
    const raw = '{"motto":"The patient river wears away stone","name":"Iron Sage"}';
    const result = parseJSONResponse<{ motto: string; name: string }>(raw);
    expect(result).not.toBeNull();
    expect(result!.motto).toBe("The patient river wears away stone");
    expect(result!.name).toBe("Iron Sage");
  });

  it("handles commentary response format", () => {
    const raw = '{"commentary":"An interesting position develops.","confidence":0.5}';
    const result = parseJSONResponse<{ commentary: string; confidence: number }>(raw);
    expect(result).not.toBeNull();
    expect(result!.commentary).toBe("An interesting position develops.");
  });

  it("handles JSON with escaped quotes", () => {
    const raw = '{"move":"h2e2","reasoning":"He said \\"attack!\\"","confidence":0.5,"commentary":"ok"}';
    const result = parseJSONResponse<{ reasoning: string }>(raw);
    expect(result).not.toBeNull();
    expect(result!.reasoning).toContain("attack!");
  });

  it("handles numeric strings for confidence", () => {
    const raw = '{"move":"h2e2","reasoning":"test","confidence":0.0,"commentary":"ok"}';
    const result = parseJSONResponse<{ confidence: number }>(raw);
    expect(result).not.toBeNull();
    expect(result!.confidence).toBe(0);
  });

  // === Edge cases flagged by CR: 3-level fallback verification ===

  it("Level 1 (direct parse): handles valid JSON with extra fields", () => {
    const raw = '{"move":"h2e2","reasoning":"test","confidence":0.8,"commentary":"ok","extra":"ignored"}';
    const result = parseJSONResponse<{ move: string }>(raw);
    expect(result).not.toBeNull();
    expect(result!.move).toBe("h2e2");
  });

  it("Level 2 (fence strip): handles json fence with leading newlines", () => {
    const raw = '```json\n\n{"move":"h2e2","reasoning":"a","confidence":0.5,"commentary":"b"}\n\n```';
    const result = parseJSONResponse<{ move: string }>(raw);
    expect(result).not.toBeNull();
    expect(result!.move).toBe("h2e2");
  });

  it("Level 2 (fence strip): handles fence with trailing text after closing", () => {
    const raw = '```json\n{"move":"h2e2","reasoning":"x","confidence":0.5,"commentary":"y"}\n```\nI hope this helps!';
    const result = parseJSONResponse<{ move: string }>(raw);
    expect(result).not.toBeNull();
    expect(result!.move).toBe("h2e2");
  });

  it("Level 3 (regex extract): finds JSON after preamble text", () => {
    const raw = 'Sure! Here is my analysis of the position:\n\n{"move":"a3a4","reasoning":"advancing","confidence":0.6,"commentary":"forward march"}';
    const result = parseJSONResponse<{ move: string }>(raw);
    expect(result).not.toBeNull();
    expect(result!.move).toBe("a3a4");
  });

  it("Level 3 (regex extract): finds JSON before trailing text", () => {
    const raw = '{"move":"b0c2","reasoning":"defensive","confidence":0.4,"commentary":"solid"} Let me know if you need anything else.';
    const result = parseJSONResponse<{ move: string }>(raw);
    expect(result).not.toBeNull();
    expect(result!.move).toBe("b0c2");
  });

  it("extracts object from JSON array via regex fallback", () => {
    // Array is rejected at Level 1, but Level 3 regex extracts the inner object
    const result = parseJSONResponse<{ move: string }>('[{"move":"h2e2"}]');
    expect(result).not.toBeNull();
    expect(result!.move).toBe("h2e2");
  });

  it("returns null for plain number", () => {
    const result = parseJSONResponse<{ move: string }>("42");
    expect(result).toBeNull();
  });

  it("returns null for plain string", () => {
    const result = parseJSONResponse<{ move: string }>('"hello"');
    expect(result).toBeNull();
  });

  it("handles response with only whitespace", () => {
    expect(parseJSONResponse("   \n\t  ")).toBeNull();
  });

  it("handles extremely long preamble before JSON", () => {
    const preamble = "A".repeat(5000);
    const raw = preamble + '\n{"move":"h2e2","reasoning":"test","confidence":0.5,"commentary":"ok"}';
    const result = parseJSONResponse<{ move: string }>(raw);
    expect(result).not.toBeNull();
    expect(result!.move).toBe("h2e2");
  });

  it("handles missing fields gracefully (returns object with undefined)", () => {
    const raw = '{"move":"h2e2"}';
    const result = parseJSONResponse<{ move: string; reasoning: string; confidence: number }>(raw);
    expect(result).not.toBeNull();
    expect(result!.move).toBe("h2e2");
    expect(result!.reasoning).toBeUndefined();
    expect(result!.confidence).toBeUndefined();
  });

  it("non-greedy regex extracts first JSON object when multiple are present (M3)", () => {
    // Before fix: greedy regex captured everything between first { and last }, failing JSON.parse
    // After fix: non-greedy captures just the first {...} block
    const raw = '{"move":"h2e2"} some text {"extra":"ignore"}';
    const result = parseJSONResponse<{ move: string }>(raw);
    expect(result).not.toBeNull();
    expect(result!.move).toBe("h2e2");
  });
});

describe("ACP protocol format", () => {
  it("handleAgentRequest is defined (agent request handler)", async () => {
    // The handleAgentRequest function is module-internal, but we verify
    // the module loads correctly with the ACP protocol support
    const mod = await import("../acp-bridge");
    expect(mod.parseJSONResponse).toBeDefined();
    expect(mod.isACPAvailable).toBeDefined();
    expect(mod.initACPBridge).toBeDefined();
    expect(mod.shutdownACPBridge).toBeDefined();
  });

  it("parseJSONResponse handles ACP session/update chunk format", () => {
    // The agent sends text chunks via session/update notifications.
    // The collected responseBuffer is then parsed by parseJSONResponse.
    // This test verifies parsing of typical ACP agent response text.
    const agentResponse = '{"move":"h2e2","reasoning":"strategic opening","confidence":0.85,"commentary":"A classical start"}';
    const result = parseJSONResponse<{ move: string; confidence: number }>(agentResponse);
    expect(result).not.toBeNull();
    expect(result!.move).toBe("h2e2");
    expect(result!.confidence).toBe(0.85);
  });

  it("parseJSONResponse handles markdown-wrapped agent response", () => {
    // Copilot CLI agent may wrap JSON in markdown code fences
    const agentResponse = "Here's my move:\n```json\n{\"move\":\"b0c2\",\"reasoning\":\"knight development\",\"confidence\":0.7,\"commentary\":\"Developing the knight\"}\n```";
    const result = parseJSONResponse<{ move: string }>(agentResponse);
    expect(result).not.toBeNull();
    expect(result!.move).toBe("b0c2");
  });

  it("parseJSONResponse handles agent response with tool-call preamble", () => {
    // If the agent tries to use tools (denied) and falls back to text,
    // the response may have non-JSON preamble
    const agentResponse = "I'll analyze the position directly.\n\n{\"move\":\"e3e4\",\"reasoning\":\"central pawn push\",\"confidence\":0.6,\"commentary\":\"Advancing to control the center\"}";
    const result = parseJSONResponse<{ move: string }>(agentResponse);
    expect(result).not.toBeNull();
    expect(result!.move).toBe("e3e4");
  });
});

// === ReasoningExtractor Tests ===

import { ReasoningExtractor } from "../acp-bridge";

describe("ReasoningExtractor", () => {
  it("extracts reasoning from complete JSON", () => {
    const extractor = new ReasoningExtractor();
    const json = '{"move":"h2e2","reasoning":"I see a strong opening","confidence":0.8}';
    const result = extractor.feed(json);
    expect(result).toBe("I see a strong opening");
  });

  it("extracts reasoning from chunked JSON", () => {
    const extractor = new ReasoningExtractor();
    const chunks = ['{"move":"h2e2","rea', 'soning":"I see', ' a strong', ' opening","confi', 'dence":0.8}'];
    let result = "";
    for (const chunk of chunks) {
      result += extractor.feed(chunk);
    }
    expect(result).toBe("I see a strong opening");
  });

  it("does NOT emit the move field", () => {
    const extractor = new ReasoningExtractor();
    const json = '{"move":"h2e2","reasoning":"thinking hard","commentary":"nice"}';
    const result = extractor.feed(json);
    expect(result).not.toContain("h2e2");
    expect(result).toBe("thinking hard");
  });

  it("does NOT emit the commentary field", () => {
    const extractor = new ReasoningExtractor();
    const json = '{"move":"b0c2","reasoning":"analyzing","confidence":0.7,"commentary":"Bold move!"}';
    const result = extractor.feed(json);
    expect(result).not.toContain("Bold move!");
    expect(result).toBe("analyzing");
  });

  it("handles escaped quotes in reasoning", () => {
    const extractor = new ReasoningExtractor();
    const json = '{"move":"a0a1","reasoning":"The opponent\\"s plan is clear","confidence":0.5}';
    const result = extractor.feed(json);
    expect(result).toBe('The opponent"s plan is clear');
  });

  it("handles escaped newlines in reasoning", () => {
    const extractor = new ReasoningExtractor();
    const json = '{"move":"a0a1","reasoning":"Line one\\nLine two","confidence":0.5}';
    const result = extractor.feed(json);
    expect(result).toBe("Line one\nLine two");
  });

  it("handles space after colon in reasoning key", () => {
    const extractor = new ReasoningExtractor();
    const json = '{"move":"h2e2","reasoning": "spaced value","confidence":0.8}';
    const result = extractor.feed(json);
    expect(result).toBe("spaced value");
  });

  it("returns empty string when no reasoning field", () => {
    const extractor = new ReasoningExtractor();
    const json = '{"move":"h2e2","confidence":0.8}';
    const result = extractor.feed(json);
    expect(result).toBe("");
  });

  it("reset clears state for next request", () => {
    const extractor = new ReasoningExtractor();
    extractor.feed('{"move":"h2e2","reasoning":"first');
    extractor.reset();
    const result = extractor.feed('{"move":"b0c2","reasoning":"second","confidence":0.5}');
    expect(result).toBe("second");
  });

  it("handles single-character chunks (worst case)", () => {
    const extractor = new ReasoningExtractor();
    const json = '{"reasoning":"ok"}';
    let result = "";
    for (const ch of json) {
      result += extractor.feed(ch);
    }
    expect(result).toBe("ok");
  });
});
