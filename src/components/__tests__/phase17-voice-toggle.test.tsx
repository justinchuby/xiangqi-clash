/**
 * @vitest-environment jsdom
 *
 * Phase 17 — VoiceToggle + SpeakingIndicator tests.
 *
 * Covers all 7 scope items:
 * 1. VoiceToggle 4-state rendering (OFF/ON-idle/ON-speaking/Unavailable)
 * 2. Three-bar speaking indicator
 * 3. Voice unavailable state (0.3 opacity, tooltip, disabled)
 * 4. Mobile treatment (same row as Sound)
 * 5. localStorage persistence
 * 6. First-enable toast callback (SC#39)
 * 7. Screen reader coexistence (SC#42)
 */

import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import {
  VoiceToggle,
  getVoiceState,
  loadVoicePreference,
  saveVoicePreference,
  isFirstEnable,
  markFirstEnable,
  VOICE_STORAGE_KEY,
  VOICE_FIRST_ENABLE_KEY,
  type VoiceState,
} from "../VoiceToggle";
import { SpeakingIndicator } from "../SpeakingIndicator";
import { Commentary, type CommentaryEntry } from "../Commentary";
import { Header } from "../Header";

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

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function setupLS() {
  mockLS = createMockStorage();
  vi.stubGlobal("localStorage", mockLS);
}

// === Helper ===

function renderToggle(overrides: Partial<Parameters<typeof VoiceToggle>[0]> = {}) {
  const defaults = {
    isEnabled: false,
    isSpeaking: false,
    isAvailable: true,
    onToggle: vi.fn(),
  };
  return render(<VoiceToggle {...defaults} {...overrides} />);
}

// === getVoiceState ===

describe("getVoiceState", () => {
  it("returns 'unavailable' when API not available", () => {
    expect(getVoiceState(false, false, false)).toBe("unavailable");
    expect(getVoiceState(true, true, false)).toBe("unavailable");
  });

  it("returns 'off' when not enabled", () => {
    expect(getVoiceState(false, false, true)).toBe("off");
  });

  it("returns 'on-idle' when enabled but not speaking", () => {
    expect(getVoiceState(true, false, true)).toBe("on-idle");
  });

  it("returns 'on-speaking' when enabled and speaking", () => {
    expect(getVoiceState(true, true, true)).toBe("on-speaking");
  });
});

// === VoiceToggle 4-state rendering ===

describe("VoiceToggle states", () => {
  it("renders OFF state with 0.5 opacity and 🗣️ icon", () => {
    renderToggle({ isEnabled: false });
    const btn = screen.getByTestId("voice-toggle");
    expect(btn).toHaveAttribute("data-voice-state", "off");
    expect(btn.style.opacity).toBe("0.5");
    expect(btn.textContent).toContain("🗣️");
  });

  it("renders ON-idle state with 1.0 opacity", () => {
    renderToggle({ isEnabled: true });
    const btn = screen.getByTestId("voice-toggle");
    expect(btn).toHaveAttribute("data-voice-state", "on-idle");
    expect(btn.style.opacity).toBe("1");
    expect(btn.textContent).toContain("🗣️");
  });

  it("renders ON-speaking state with speaking indicator", () => {
    renderToggle({ isEnabled: true, isSpeaking: true });
    const btn = screen.getByTestId("voice-toggle");
    expect(btn).toHaveAttribute("data-voice-state", "on-speaking");
    expect(screen.getByTestId("speaking-indicator")).toBeInTheDocument();
    // Should NOT show 🗣️ emoji when speaking (replaced by bars)
    expect(btn.textContent).not.toContain("🗣️");
  });

  it("renders Unavailable state with 0.3 opacity", () => {
    renderToggle({ isAvailable: false });
    const btn = screen.getByTestId("voice-toggle");
    expect(btn).toHaveAttribute("data-voice-state", "unavailable");
    expect(btn.style.opacity).toBe("0.3");
  });

  it("unavailable state has not-allowed cursor and pointer-events none", () => {
    renderToggle({ isAvailable: false });
    const btn = screen.getByTestId("voice-toggle");
    expect(btn.style.cursor).toBe("not-allowed");
    expect(btn.style.pointerEvents).toBe("none");
  });

  it("unavailable state has explanatory tooltip", () => {
    renderToggle({ isAvailable: false });
    const btn = screen.getByTestId("voice-toggle");
    expect(btn.title).toContain("Web Speech API");
    expect(btn.title).toContain("Chrome or Edge");
  });

  it("unavailable button is disabled", () => {
    renderToggle({ isAvailable: false });
    const btn = screen.getByTestId("voice-toggle");
    expect(btn).toBeDisabled();
  });
});

// === Aria labels ===

describe("VoiceToggle accessibility", () => {
  it("OFF state has correct aria-label", () => {
    renderToggle({ isEnabled: false });
    expect(screen.getByTestId("voice-toggle")).toHaveAttribute("aria-label", "Enable voice");
  });

  it("ON-idle state has correct aria-label", () => {
    renderToggle({ isEnabled: true });
    expect(screen.getByTestId("voice-toggle")).toHaveAttribute("aria-label", "Disable voice");
  });

  it("ON-speaking state has correct aria-label", () => {
    renderToggle({ isEnabled: true, isSpeaking: true });
    expect(screen.getByTestId("voice-toggle")).toHaveAttribute("aria-label", "Voice speaking");
  });

  it("Unavailable state has correct aria-label", () => {
    renderToggle({ isAvailable: false });
    expect(screen.getByTestId("voice-toggle")).toHaveAttribute("aria-label", "Voice unavailable");
  });

  it("aria-pressed reflects enabled state", () => {
    renderToggle({ isEnabled: true });
    expect(screen.getByTestId("voice-toggle")).toHaveAttribute("aria-pressed", "true");
  });

  it("aria-pressed is false when disabled", () => {
    renderToggle({ isEnabled: false });
    expect(screen.getByTestId("voice-toggle")).toHaveAttribute("aria-pressed", "false");
  });

  it("speaking indicator is aria-hidden (screen reader coexistence SC#42)", () => {
    renderToggle({ isEnabled: true, isSpeaking: true });
    expect(screen.getByTestId("speaking-indicator")).toHaveAttribute("aria-hidden", "true");
  });
});

// === Toggle behavior ===

describe("VoiceToggle interaction", () => {
  it("calls onToggle when clicked in OFF state", () => {
    const onToggle = vi.fn();
    renderToggle({ isEnabled: false, onToggle });
    fireEvent.click(screen.getByTestId("voice-toggle"));
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it("calls onToggle when clicked in ON-idle state", () => {
    const onToggle = vi.fn();
    renderToggle({ isEnabled: true, onToggle });
    fireEvent.click(screen.getByTestId("voice-toggle"));
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it("does NOT call onToggle when unavailable", () => {
    const onToggle = vi.fn();
    renderToggle({ isAvailable: false, onToggle });
    // Button is disabled, click doesn't fire
    fireEvent.click(screen.getByTestId("voice-toggle"));
    expect(onToggle).not.toHaveBeenCalled();
  });
});

// === First-enable toast (SC#39) ===

describe("VoiceToggle first-enable toast", () => {
  it("calls onFirstEnable on first activation", () => {
    setupLS();
    const onFirstEnable = vi.fn();
    renderToggle({ isEnabled: false, onToggle: vi.fn(), onFirstEnable });
    fireEvent.click(screen.getByTestId("voice-toggle"));
    expect(onFirstEnable).toHaveBeenCalledTimes(1);
  });

  it("does NOT call onFirstEnable on subsequent activations", () => {
    setupLS();
    markFirstEnable(); // Mark as already done
    const onFirstEnable = vi.fn();
    renderToggle({ isEnabled: false, onToggle: vi.fn(), onFirstEnable });
    fireEvent.click(screen.getByTestId("voice-toggle"));
    expect(onFirstEnable).not.toHaveBeenCalled();
  });

  it("does NOT call onFirstEnable when disabling voice", () => {
    setupLS();
    const onFirstEnable = vi.fn();
    renderToggle({ isEnabled: true, onToggle: vi.fn(), onFirstEnable });
    fireEvent.click(screen.getByTestId("voice-toggle"));
    expect(onFirstEnable).not.toHaveBeenCalled();
  });
});

// === localStorage persistence ===

describe("Voice localStorage persistence", () => {
  it("loadVoicePreference returns false by default", () => {
    setupLS();
    expect(loadVoicePreference()).toBe(false);
  });

  it("loadVoicePreference returns true when saved as on", () => {
    setupLS();
    mockLS.setItem(VOICE_STORAGE_KEY, "on");
    expect(loadVoicePreference()).toBe(true);
  });

  it("saveVoicePreference saves 'on' when enabled", () => {
    setupLS();
    saveVoicePreference(true);
    expect(mockLS.setItem).toHaveBeenCalledWith(VOICE_STORAGE_KEY, "on");
  });

  it("saveVoicePreference saves 'off' when disabled", () => {
    setupLS();
    saveVoicePreference(false);
    expect(mockLS.setItem).toHaveBeenCalledWith(VOICE_STORAGE_KEY, "off");
  });

  it("isFirstEnable returns true initially", () => {
    setupLS();
    expect(isFirstEnable()).toBe(true);
  });

  it("isFirstEnable returns false after markFirstEnable", () => {
    setupLS();
    markFirstEnable();
    expect(isFirstEnable()).toBe(false);
    expect(mockLS.setItem).toHaveBeenCalledWith(VOICE_FIRST_ENABLE_KEY, "done");
  });

  it("loadVoicePreference handles localStorage errors gracefully", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => { throw new Error("no access"); },
      setItem: vi.fn(), removeItem: vi.fn(), clear: vi.fn(),
      length: 0, key: vi.fn(),
    });
    expect(loadVoicePreference()).toBe(false);
  });
});

// === SpeakingIndicator ===

describe("SpeakingIndicator", () => {
  it("renders three bars", () => {
    render(<SpeakingIndicator />);
    const indicator = screen.getByTestId("speaking-indicator");
    const bars = indicator.querySelectorAll("span");
    expect(bars.length).toBe(3);
  });

  it("has voice-bars CSS class for animation", () => {
    render(<SpeakingIndicator />);
    const indicator = screen.getByTestId("speaking-indicator");
    expect(indicator.classList.contains("voice-bars")).toBe(true);
  });

  it("uses specified size", () => {
    render(<SpeakingIndicator size={16} />);
    const indicator = screen.getByTestId("speaking-indicator");
    expect(indicator.style.height).toBe("16px");
  });

  it("defaults to 12px height", () => {
    render(<SpeakingIndicator />);
    const indicator = screen.getByTestId("speaking-indicator");
    expect(indicator.style.height).toBe("12px");
  });

  it("is aria-hidden (decorative, does not conflict with screen readers)", () => {
    render(<SpeakingIndicator />);
    expect(screen.getByTestId("speaking-indicator")).toHaveAttribute("aria-hidden", "true");
  });
});

// === Commentary speaking indicator ===

describe("Commentary speaking indicator", () => {
  const entries: CommentaryEntry[] = [
    { id: 1, text: "A solid opening move.", player: "red", moveNumber: 1, timestamp: 1000 },
  ];

  it("does NOT show speaking indicator by default", () => {
    render(<Commentary entries={entries} />);
    expect(screen.queryByTestId("commentary-speaking-indicator")).not.toBeInTheDocument();
  });

  it("shows speaking indicator when isSpeaking=true", () => {
    render(<Commentary entries={entries} isSpeaking={true} />);
    expect(screen.getByTestId("commentary-speaking-indicator")).toBeInTheDocument();
  });

  it("hides speaking indicator when isSpeaking=false", () => {
    render(<Commentary entries={entries} isSpeaking={false} />);
    expect(screen.queryByTestId("commentary-speaking-indicator")).not.toBeInTheDocument();
  });

  it("indicator is inside Commentary header (next to title)", () => {
    render(<Commentary entries={entries} isSpeaking={true} />);
    const indicator = screen.getByTestId("commentary-speaking-indicator");
    // Should be hidden on mobile via md:inline-flex
    expect(indicator.classList.contains("hidden")).toBe(true);
    expect(indicator.classList.contains("md:inline-flex")).toBe(true);
  });
});

// === Header integration ===

describe("Header VoiceToggle integration", () => {
  const baseHeaderProps = {
    isPlaying: true,
    isPaused: false,
    speed: "medium" as const,
    onSetSpeed: vi.fn(),
    onTogglePause: vi.fn(),
    onReset: vi.fn(),
    acpAvailable: true,
    isMuted: false,
    onToggleMute: vi.fn(),
  };

  it("renders VoiceToggle when onToggleVoice is provided", () => {
    render(<Header {...baseHeaderProps} onToggleVoice={vi.fn()} />);
    expect(screen.getByTestId("voice-toggle")).toBeInTheDocument();
  });

  it("does NOT render VoiceToggle when onToggleVoice is not provided", () => {
    render(<Header {...baseHeaderProps} />);
    expect(screen.queryByTestId("voice-toggle")).not.toBeInTheDocument();
  });

  it("VoiceToggle renders in same row as Sound toggle", () => {
    render(<Header {...baseHeaderProps} onToggleVoice={vi.fn()} />);
    const soundBtn = screen.getByLabelText("Toggle sound");
    const voiceBtn = screen.getByTestId("voice-toggle");
    // Both should share the same parent flex container
    expect(soundBtn.parentElement).toBe(voiceBtn.parentElement);
  });

  it("Sound and Voice toggles are independent (SC#43)", () => {
    const onToggleMute = vi.fn();
    const onToggleVoice = vi.fn();
    render(
      <Header
        {...baseHeaderProps}
        isMuted={true}
        isVoiceEnabled={true}
        onToggleMute={onToggleMute}
        onToggleVoice={onToggleVoice}
      />
    );
    // Sound is muted (0.5 opacity) but voice is enabled (1.0 opacity)
    const soundBtn = screen.getByLabelText("Toggle sound");
    const voiceBtn = screen.getByTestId("voice-toggle");
    expect(soundBtn.style.opacity).toBe("0.5");
    expect(voiceBtn.style.opacity).toBe("1");
  });
});

// === Voice state constants ===

describe("Voice state constants", () => {
  it("VOICE_STORAGE_KEY matches expected value", () => {
    expect(VOICE_STORAGE_KEY).toBe("xiangqi-clash-voice");
  });

  it("VOICE_FIRST_ENABLE_KEY matches expected value", () => {
    expect(VOICE_FIRST_ENABLE_KEY).toBe("xiangqi-clash-voice-first-enable");
  });

  it("all voice states are valid", () => {
    const states: VoiceState[] = ["off", "on-idle", "on-speaking", "unavailable"];
    for (const s of states) {
      expect(typeof s).toBe("string");
    }
    expect(states.length).toBe(4);
  });
});
