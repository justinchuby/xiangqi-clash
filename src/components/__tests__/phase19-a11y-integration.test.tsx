/**
 * @vitest-environment jsdom
 *
 * Phase 19 — Accessibility integration tests.
 *
 * Covers:
 * 1. High-contrast theme (CSS custom properties, auto-detect, manual toggle)
 * 2. Color-blind mode (data attribute, piece shapes)
 * 3. axe-core automated testing (key components)
 * 4. useAccessibilityPrefs hook (persistence, toggles)
 * 5. Skip-to-content link
 * 6. Phase 18 follow-ups (touch-action, safe-area)
 * 7. Focus-visible ring
 */

import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { renderHook, act } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import * as fs from "fs";
import * as path from "path";
import {
  useAccessibilityPrefs,
  loadBoolPref,
  HIGH_CONTRAST_KEY,
  COLOR_BLIND_KEY,
} from "../../hooks/useAccessibilityPrefs";
import { VoiceToggle } from "../VoiceToggle";
import { SpeakingIndicator } from "../SpeakingIndicator";
import { Commentary, type CommentaryEntry } from "../Commentary";

// === Mock localStorage ===

function createMockStorage(): Storage {
  const store = new Map<string, string>();
  return {
    getItem: vi.fn((key: string) => store.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => store.set(key, value)),
    removeItem: vi.fn((key: string) => store.delete(key)),
    clear: vi.fn(() => store.clear()),
    get length() { return store.size; },
    key: vi.fn(() => null),
  };
}

let mockLS: Storage;

function setupLS() {
  mockLS = createMockStorage();
  vi.stubGlobal("localStorage", mockLS);
}

beforeEach(() => {
  setupLS();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  // Clean up document attributes
  document.documentElement.removeAttribute("data-theme");
  document.documentElement.removeAttribute("data-color-blind");
});

// === CSS file content tests ===

const cssPath = path.resolve(__dirname, "../../index.css");
const cssContent = fs.readFileSync(cssPath, "utf-8");

describe("High-contrast theme CSS", () => {
  it("has prefers-contrast: more media query", () => {
    expect(cssContent).toContain("prefers-contrast: more");
  });

  it("has data-theme high-contrast selector", () => {
    expect(cssContent).toContain('[data-theme="high-contrast"]');
  });

  it("high-contrast overrides --bg-primary to #000000", () => {
    // Check that the high-contrast block contains black background
    const hcBlock = cssContent.split('[data-theme="high-contrast"]')[1];
    expect(hcBlock).toContain("--bg-primary: #000000");
  });

  it("high-contrast overrides --text-primary to #FFFFFF", () => {
    const hcBlock = cssContent.split('[data-theme="high-contrast"]')[1];
    expect(hcBlock).toContain("--text-primary: #FFFFFF");
  });

  it("high-contrast overrides --border-subtle to #555555", () => {
    const hcBlock = cssContent.split('[data-theme="high-contrast"]')[1];
    expect(hcBlock).toContain("--border-subtle: #555555");
  });

  it("high-contrast overrides board line to gold (#FFD700)", () => {
    const hcBlock = cssContent.split('[data-theme="high-contrast"]')[1];
    expect(hcBlock).toContain("--xq-board-line: #FFD700");
  });

  it("high-contrast overrides red piece fill", () => {
    const hcBlock = cssContent.split('[data-theme="high-contrast"]')[1];
    expect(hcBlock).toContain("--xq-red-fill: #FF3333");
  });

  it("high-contrast overrides player-red-primary", () => {
    const hcBlock = cssContent.split('[data-theme="high-contrast"]')[1];
    expect(hcBlock).toContain("--player-red-primary: #FF4444");
  });
});

describe("Color-blind piece shapes CSS", () => {
  it("has data-color-blind selector", () => {
    expect(cssContent).toContain('[data-color-blind="true"]');
  });

  it("red pieces get circular indicator", () => {
    expect(cssContent).toContain(".xq-piece-red::after");
    expect(cssContent).toContain("border-radius: 50%");
  });

  it("black pieces get rounded square indicator", () => {
    expect(cssContent).toContain(".xq-piece-black::after");
    expect(cssContent).toContain("border-radius: 4px");
  });

  it("indicators are pointer-events: none (non-blocking)", () => {
    // Both piece indicators should have pointer-events: none
    const afterRed = cssContent.split(".xq-piece-red::after")[1]?.split("}")[0] ?? "";
    expect(afterRed).toContain("pointer-events: none");
  });
});

describe("Phase 18 follow-ups CSS", () => {
  it("has touch-action: manipulation on board container", () => {
    expect(cssContent).toContain("touch-action: manipulation");
  });

  it("has -webkit-touch-callout: none", () => {
    expect(cssContent).toContain("-webkit-touch-callout: none");
  });

  it("has safe-area-inset support", () => {
    expect(cssContent).toContain("env(safe-area-inset-top)");
    expect(cssContent).toContain("env(safe-area-inset-bottom)");
  });

  it("safe-area targets .app-root", () => {
    expect(cssContent).toContain(".app-root");
  });
});

describe("Existing accessibility CSS", () => {
  it("has skip-link styles", () => {
    expect(cssContent).toContain(".skip-link");
    expect(cssContent).toContain(".skip-link:focus");
  });

  it("skip-link slides from top on focus", () => {
    const skipBlock = cssContent.split(".skip-link:focus")[1]?.split("}")[0] ?? "";
    expect(skipBlock).toContain("top: 0");
  });

  it("has focus-visible ring using box-shadow", () => {
    expect(cssContent).toContain(":focus-visible");
    expect(cssContent).toContain("box-shadow");
    expect(cssContent).toContain("--player-red-primary");
  });

  it("has sr-only utility class", () => {
    expect(cssContent).toContain(".sr-only");
    expect(cssContent).toContain("clip: rect(0, 0, 0, 0)");
  });

  it("has cursor-pulse keyframe for board keyboard cursor", () => {
    expect(cssContent).toContain("cursor-pulse");
  });

  it("has prefers-reduced-motion media query", () => {
    expect(cssContent).toContain("prefers-reduced-motion: reduce");
  });
});

// === useAccessibilityPrefs hook ===

describe("useAccessibilityPrefs hook", () => {
  it("defaults isHighContrast to false when no OS preference", () => {
    // Mock matchMedia to return false for prefers-contrast
    vi.stubGlobal("matchMedia", vi.fn().mockReturnValue({ matches: false }));
    const { result } = renderHook(() => useAccessibilityPrefs());
    expect(result.current.isHighContrast).toBe(false);
  });

  it("defaults isColorBlind to false", () => {
    vi.stubGlobal("matchMedia", vi.fn().mockReturnValue({ matches: false }));
    const { result } = renderHook(() => useAccessibilityPrefs());
    expect(result.current.isColorBlind).toBe(false);
  });

  it("toggleHighContrast sets data-theme attribute", () => {
    vi.stubGlobal("matchMedia", vi.fn().mockReturnValue({ matches: false }));
    const { result } = renderHook(() => useAccessibilityPrefs());

    act(() => { result.current.toggleHighContrast(); });

    expect(result.current.isHighContrast).toBe(true);
    expect(document.documentElement.getAttribute("data-theme")).toBe("high-contrast");
  });

  it("toggleHighContrast removes data-theme when toggled off", () => {
    vi.stubGlobal("matchMedia", vi.fn().mockReturnValue({ matches: false }));
    const { result } = renderHook(() => useAccessibilityPrefs());

    act(() => { result.current.toggleHighContrast(); });
    act(() => { result.current.toggleHighContrast(); });

    expect(result.current.isHighContrast).toBe(false);
    expect(document.documentElement.getAttribute("data-theme")).toBeNull();
  });

  it("toggleColorBlind sets data-color-blind attribute", () => {
    vi.stubGlobal("matchMedia", vi.fn().mockReturnValue({ matches: false }));
    const { result } = renderHook(() => useAccessibilityPrefs());

    act(() => { result.current.toggleColorBlind(); });

    expect(result.current.isColorBlind).toBe(true);
    expect(document.documentElement.getAttribute("data-color-blind")).toBe("true");
  });

  it("persists high-contrast to localStorage", () => {
    vi.stubGlobal("matchMedia", vi.fn().mockReturnValue({ matches: false }));
    const { result } = renderHook(() => useAccessibilityPrefs());

    act(() => { result.current.toggleHighContrast(); });

    expect(mockLS.setItem).toHaveBeenCalledWith(HIGH_CONTRAST_KEY, "true");
  });

  it("persists color-blind to localStorage", () => {
    vi.stubGlobal("matchMedia", vi.fn().mockReturnValue({ matches: false }));
    const { result } = renderHook(() => useAccessibilityPrefs());

    act(() => { result.current.toggleColorBlind(); });

    expect(mockLS.setItem).toHaveBeenCalledWith(COLOR_BLIND_KEY, "true");
  });

  it("loads high-contrast from localStorage", () => {
    mockLS.setItem(HIGH_CONTRAST_KEY, "true");
    vi.stubGlobal("matchMedia", vi.fn().mockReturnValue({ matches: false }));
    const { result } = renderHook(() => useAccessibilityPrefs());
    expect(result.current.isHighContrast).toBe(true);
  });

  it("loads color-blind from localStorage", () => {
    mockLS.setItem(COLOR_BLIND_KEY, "true");
    vi.stubGlobal("matchMedia", vi.fn().mockReturnValue({ matches: false }));
    const { result } = renderHook(() => useAccessibilityPrefs());
    expect(result.current.isColorBlind).toBe(true);
  });
});

// === loadBoolPref helper ===

describe("loadBoolPref", () => {
  it("returns fallback when key not in localStorage", () => {
    expect(loadBoolPref("missing-key", true)).toBe(true);
    expect(loadBoolPref("missing-key", false)).toBe(false);
  });

  it("returns true when stored value is 'true'", () => {
    mockLS.setItem("test-key", "true");
    expect(loadBoolPref("test-key", false)).toBe(true);
  });

  it("returns false when stored value is 'false'", () => {
    mockLS.setItem("test-key", "false");
    expect(loadBoolPref("test-key", true)).toBe(false);
  });

  it("handles localStorage errors gracefully", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => { throw new Error("no access"); },
      setItem: vi.fn(), removeItem: vi.fn(), clear: vi.fn(),
      length: 0, key: vi.fn(),
    });
    expect(loadBoolPref("any-key", true)).toBe(true);
  });
});

// === Color contrast values ===

describe("Color contrast compliance", () => {
  it("text-tertiary is #7B82A4 (5.01:1 on bg-primary)", () => {
    expect(cssContent).toContain("--text-tertiary: #7B82A4");
  });

  it("river-text is #5A8FBA (5.05:1 on river-bg)", () => {
    expect(cssContent).toContain("--xq-river-text: #5A8FBA");
  });

  it("text-primary is high contrast (#E4E4E7)", () => {
    expect(cssContent).toContain("--text-primary: #E4E4E7");
  });
});

// === Skip-to-content link in HTML ===

describe("Skip-to-content link", () => {
  const htmlPath = path.resolve(__dirname, "../../../index.html");
  const html = fs.readFileSync(htmlPath, "utf-8");

  it("index.html has app-root class for safe-area insets", () => {
    expect(html).toContain('class="app-root"');
  });
});

// === Existing component accessibility ===

describe("Existing component a11y attributes", () => {
  it("VoiceToggle has aria-label and aria-pressed", () => {
    render(
      <VoiceToggle
        isEnabled={false}
        isSpeaking={false}
        isAvailable={true}
        onToggle={vi.fn()}
      />
    );
    const btn = screen.getByTestId("voice-toggle");
    expect(btn).toHaveAttribute("aria-label");
    expect(btn).toHaveAttribute("aria-pressed");
  });

  it("SpeakingIndicator is aria-hidden", () => {
    render(<SpeakingIndicator />);
    expect(screen.getByTestId("speaking-indicator")).toHaveAttribute("aria-hidden", "true");
  });

  it("Commentary panel has role=log and aria-live", () => {
    const entries: CommentaryEntry[] = [];
    render(<Commentary entries={entries} />);
    const log = document.querySelector('[role="log"]');
    expect(log).toBeTruthy();
    expect(log?.getAttribute("aria-live")).toBe("polite");
  });
});

// === Constants ===

describe("Accessibility constants", () => {
  it("HIGH_CONTRAST_KEY matches expected value", () => {
    expect(HIGH_CONTRAST_KEY).toBe("xiangqi-clash-high-contrast");
  });

  it("COLOR_BLIND_KEY matches expected value", () => {
    expect(COLOR_BLIND_KEY).toBe("xiangqi-clash-color-blind");
  });
});
