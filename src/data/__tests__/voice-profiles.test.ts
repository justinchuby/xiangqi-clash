/**
 * Tests for voice profiles — per-archetype voice configuration.
 *
 * Phase 17.
 */

import { describe, it, expect } from "vitest";
import {
  VOICE_PROFILES,
  MOOD_MODIFIERS,
  DRAMATIC_SILENCE_MS,
  TRANSITION_DURATION_MS,
  applyMoodToProfile,
  getEffectiveProfile,
  getDramaticSilence,
  injectCadence,
  formatOpeningAnnouncement,
  type VoiceProfile,
  type TransitionStyle,
  type DramaticEvent,
} from "../voice-profiles";
import type { ArchetypeId } from "../../../shared/archetype-constants";
import type { Mood } from "../../types";

// === Voice Profiles ===

const ALL_ARCHETYPES: ArchetypeId[] = [
  "philosopher", "tactician", "scholar", "trickster", "general",
];

const ALL_MOODS: Mood[] = [
  "confident", "focused", "neutral", "nervous", "desperate", "overconfident",
];

describe("VOICE_PROFILES", () => {
  it("defines a profile for every archetype", () => {
    for (const arch of ALL_ARCHETYPES) {
      expect(VOICE_PROFILES[arch]).toBeDefined();
      expect(VOICE_PROFILES[arch].profile).toBeDefined();
      expect(VOICE_PROFILES[arch].cadence).toBeDefined();
      expect(VOICE_PROFILES[arch].transitionStyle).toBeDefined();
    }
  });

  it("all pitch values are in valid SpeechSynthesis range (0.1–2.0)", () => {
    for (const arch of ALL_ARCHETYPES) {
      const { pitch } = VOICE_PROFILES[arch].profile;
      expect(pitch).toBeGreaterThanOrEqual(0.1);
      expect(pitch).toBeLessThanOrEqual(2.0);
    }
  });

  it("all rate values are in valid range (0.1–10.0)", () => {
    for (const arch of ALL_ARCHETYPES) {
      const { rate } = VOICE_PROFILES[arch].profile;
      expect(rate).toBeGreaterThanOrEqual(0.1);
      expect(rate).toBeLessThanOrEqual(10.0);
    }
  });

  it("all volume values are in valid range (0.0–1.0)", () => {
    for (const arch of ALL_ARCHETYPES) {
      const { volume } = VOICE_PROFILES[arch].profile;
      expect(volume).toBeGreaterThanOrEqual(0.0);
      expect(volume).toBeLessThanOrEqual(1.0);
    }
  });

  it("each archetype has distinct pitch/rate pair", () => {
    const seen = new Set<string>();
    for (const arch of ALL_ARCHETYPES) {
      const { pitch, rate } = VOICE_PROFILES[arch].profile;
      const key = `${pitch}:${rate}`;
      expect(seen.has(key), `${arch} shares pitch/rate with another archetype`).toBe(false);
      seen.add(key);
    }
  });

  it("each archetype has a unique transition style", () => {
    const styles = ALL_ARCHETYPES.map((a) => VOICE_PROFILES[a].transitionStyle);
    expect(new Set(styles).size).toBe(ALL_ARCHETYPES.length);
  });

  it("matches Designer spec values exactly", () => {
    expect(VOICE_PROFILES.philosopher.profile).toEqual({ pitch: 0.9, rate: 0.85, volume: 0.9 });
    expect(VOICE_PROFILES.tactician.profile).toEqual({ pitch: 1.1, rate: 1.15, volume: 1.0 });
    expect(VOICE_PROFILES.scholar.profile).toEqual({ pitch: 1.0, rate: 0.9, volume: 0.85 });
    expect(VOICE_PROFILES.trickster.profile).toEqual({ pitch: 1.2, rate: 1.1, volume: 0.95 });
    expect(VOICE_PROFILES.general.profile).toEqual({ pitch: 0.85, rate: 1.0, volume: 1.0 });
  });

  it("assigns correct transition styles per archetype", () => {
    expect(VOICE_PROFILES.philosopher.transitionStyle).toBe("gradual");
    expect(VOICE_PROFILES.tactician.transitionStyle).toBe("abrupt");
    expect(VOICE_PROFILES.scholar.transitionStyle).toBe("stepwise");
    expect(VOICE_PROFILES.trickster.transitionStyle).toBe("chaotic");
    expect(VOICE_PROFILES.general.transitionStyle).toBe("reluctant");
  });
});

// === Mood Modifiers ===

describe("MOOD_MODIFIERS", () => {
  it("defines a modifier for every mood", () => {
    for (const mood of ALL_MOODS) {
      expect(MOOD_MODIFIERS[mood]).toBeDefined();
    }
  });

  it("pitch deltas are within tight range (±0.05)", () => {
    for (const mood of ALL_MOODS) {
      expect(Math.abs(MOOD_MODIFIERS[mood].pitchDelta)).toBeLessThanOrEqual(0.05);
    }
  });

  it("rate deltas are within tight range (±0.1)", () => {
    for (const mood of ALL_MOODS) {
      expect(Math.abs(MOOD_MODIFIERS[mood].rateDelta)).toBeLessThanOrEqual(0.1);
    }
  });

  it("volume deltas are within tight range (±0.05)", () => {
    for (const mood of ALL_MOODS) {
      expect(Math.abs(MOOD_MODIFIERS[mood].volumeDelta)).toBeLessThanOrEqual(0.05);
    }
  });

  it("neutral and focused moods have zero deltas", () => {
    expect(MOOD_MODIFIERS.neutral).toEqual({ pitchDelta: 0, rateDelta: 0, volumeDelta: 0 });
    expect(MOOD_MODIFIERS.focused).toEqual({ pitchDelta: 0, rateDelta: 0, volumeDelta: 0 });
  });

  it("confident mood increases rate (+0.05)", () => {
    expect(MOOD_MODIFIERS.confident.rateDelta).toBe(0.05);
  });

  it("nervous mood decreases rate and volume", () => {
    expect(MOOD_MODIFIERS.nervous.rateDelta).toBeLessThan(0);
    expect(MOOD_MODIFIERS.nervous.volumeDelta).toBeLessThan(0);
  });

  it("desperate mood has largest negative deltas", () => {
    const { rateDelta, volumeDelta } = MOOD_MODIFIERS.desperate;
    expect(rateDelta).toBeLessThan(MOOD_MODIFIERS.nervous.rateDelta);
    expect(volumeDelta).toBeLessThan(MOOD_MODIFIERS.nervous.volumeDelta);
  });
});

// === applyMoodToProfile ===

describe("applyMoodToProfile", () => {
  const base: VoiceProfile = { pitch: 1.0, rate: 1.0, volume: 0.9 };

  it("returns base values for neutral mood", () => {
    const result = applyMoodToProfile(base, "neutral");
    expect(result).toEqual(base);
  });

  it("increases rate for confident mood", () => {
    const result = applyMoodToProfile(base, "confident");
    expect(result.rate).toBeGreaterThan(base.rate);
  });

  it("decreases rate and volume for desperate mood", () => {
    const result = applyMoodToProfile(base, "desperate");
    expect(result.rate).toBeLessThan(base.rate);
    expect(result.volume).toBeLessThan(base.volume);
  });

  it("clamps pitch to minimum 0.1", () => {
    const lowPitch: VoiceProfile = { pitch: 0.12, rate: 1.0, volume: 1.0 };
    const result = applyMoodToProfile(lowPitch, "desperate");
    expect(result.pitch).toBeGreaterThanOrEqual(0.1);
  });

  it("clamps volume to maximum 1.0", () => {
    const highVol: VoiceProfile = { pitch: 1.0, rate: 1.0, volume: 0.99 };
    const result = applyMoodToProfile(highVol, "overconfident");
    expect(result.volume).toBeLessThanOrEqual(1.0);
  });
});

// === getEffectiveProfile ===

describe("getEffectiveProfile", () => {
  it("returns a valid profile for every archetype + mood combination", () => {
    for (const arch of ALL_ARCHETYPES) {
      for (const mood of ALL_MOODS) {
        const profile = getEffectiveProfile(arch, mood);
        expect(profile.pitch).toBeGreaterThanOrEqual(0.1);
        expect(profile.pitch).toBeLessThanOrEqual(2.0);
        expect(profile.rate).toBeGreaterThanOrEqual(0.1);
        expect(profile.rate).toBeLessThanOrEqual(10.0);
        expect(profile.volume).toBeGreaterThanOrEqual(0.0);
        expect(profile.volume).toBeLessThanOrEqual(1.0);
      }
    }
  });

  it("philosopher neutral matches base profile exactly", () => {
    const profile = getEffectiveProfile("philosopher", "neutral");
    expect(profile).toEqual(VOICE_PROFILES.philosopher.profile);
  });

  it("tactician confident has higher rate than base", () => {
    const base = VOICE_PROFILES.tactician.profile;
    const confident = getEffectiveProfile("tactician", "confident");
    expect(confident.rate).toBeGreaterThan(base.rate);
  });
});

// === getDramaticSilence ===

describe("getDramaticSilence", () => {
  it("checkmate has the longest base silence", () => {
    expect(DRAMATIC_SILENCE_MS.checkmate).toBeGreaterThan(DRAMATIC_SILENCE_MS.blunder);
    expect(DRAMATIC_SILENCE_MS.checkmate).toBeGreaterThan(DRAMATIC_SILENCE_MS.brilliant);
  });

  it("philosopher has longer silence than tactician for checkmate", () => {
    const philSilence = getDramaticSilence("philosopher", "checkmate");
    const tactSilence = getDramaticSilence("tactician", "checkmate");
    expect(philSilence).toBeGreaterThan(tactSilence);
  });

  it("trickster has shortest silence for blunder", () => {
    const trickSilence = getDramaticSilence("trickster", "blunder");
    for (const arch of ALL_ARCHETYPES) {
      if (arch === "trickster") continue;
      expect(trickSilence).toBeLessThanOrEqual(getDramaticSilence(arch, "blunder"));
    }
  });

  it("returns positive value for all archetype + event combos", () => {
    const events: DramaticEvent[] = ["checkmate", "blunder", "brilliant", "check", "capture", "opening"];
    for (const arch of ALL_ARCHETYPES) {
      for (const event of events) {
        expect(getDramaticSilence(arch, event)).toBeGreaterThan(0);
      }
    }
  });
});

// === Transition Duration ===

describe("TRANSITION_DURATION_MS", () => {
  it("abrupt has zero duration", () => {
    expect(TRANSITION_DURATION_MS.abrupt).toBe(0);
  });

  it("reluctant has longest duration", () => {
    const styles: TransitionStyle[] = ["gradual", "abrupt", "stepwise", "chaotic", "reluctant"];
    for (const style of styles) {
      expect(TRANSITION_DURATION_MS.reluctant).toBeGreaterThanOrEqual(TRANSITION_DURATION_MS[style]);
    }
  });
});

// === Cadence Injection ===

describe("injectCadence", () => {
  it("returns empty array for empty text", () => {
    expect(injectCadence("", "philosopher")).toEqual([]);
  });

  it("returns single segment for single sentence", () => {
    const result = injectCadence("A quiet move.", "philosopher");
    expect(result).toHaveLength(1);
    expect(result[0].text).toBe("A quiet move.");
    expect(result[0].preDelayMs).toBe(0);
  });

  it("splits multi-sentence text into segments", () => {
    const result = injectCadence("First sentence. Second sentence. Third sentence.", "tactician");
    expect(result.length).toBe(3);
    expect(result[0].preDelayMs).toBe(0);
    expect(result[1].preDelayMs).toBeGreaterThan(0);
    expect(result[2].preDelayMs).toBeGreaterThan(0);
  });

  it("philosopher has longer inter-sentence pauses than tactician", () => {
    const text = "First move. Second move.";
    const philSegments = injectCadence(text, "philosopher");
    const tactSegments = injectCadence(text, "tactician");
    expect(philSegments[1].preDelayMs).toBeGreaterThan(tactSegments[1].preDelayMs);
  });

  it("adds extra pause before dramatic keywords for emphasis archetypes", () => {
    const normalText = "A normal move. Another normal move.";
    const dramaticText = "A normal move. The checkmate is devastating!";
    const tactNormal = injectCadence(normalText, "tactician");
    const tactDramatic = injectCadence(dramaticText, "tactician");

    // Tactician (emphasisOnCaptures: true) adds extra 200ms for dramatic keyword
    expect(tactDramatic[1].preDelayMs).toBeGreaterThan(tactNormal[1].preDelayMs);
  });

  it("handles text with exclamation marks and question marks", () => {
    const result = injectCadence("Check! Will the king escape? Unlikely.", "general");
    expect(result.length).toBe(3);
  });

  it("handles text with em-dashes as separators", () => {
    const result = injectCadence("A bold sacrifice— the crowd gasps.", "trickster");
    expect(result.length).toBe(2);
  });
});

// === Opening Announcement ===

describe("formatOpeningAnnouncement", () => {
  it("formats name and classification", () => {
    expect(formatOpeningAnnouncement("Central Cannon", "aggressive"))
      .toBe("Central Cannon. Aggressive.");
  });

  it("capitalizes classification", () => {
    expect(formatOpeningAnnouncement("Screen Horse", "positional"))
      .toBe("Screen Horse. Positional.");
  });

  it("handles all classifications", () => {
    const classifications = ["aggressive", "positional", "defensive", "flexible", "sharp", "unorthodox"] as const;
    for (const c of classifications) {
      const result = formatOpeningAnnouncement("Test", c);
      expect(result).toContain(c.charAt(0).toUpperCase() + c.slice(1));
    }
  });

  it("produces short text (under 50 chars for typical openings)", () => {
    const result = formatOpeningAnnouncement("Central Cannon", "aggressive");
    expect(result.length).toBeLessThan(50);
  });
});

// === Cross-cutting ===

describe("voice profile consistency", () => {
  it("all archetypes produce valid profiles for all moods without NaN", () => {
    for (const arch of ALL_ARCHETYPES) {
      for (const mood of ALL_MOODS) {
        const profile = getEffectiveProfile(arch, mood);
        expect(Number.isNaN(profile.pitch)).toBe(false);
        expect(Number.isNaN(profile.rate)).toBe(false);
        expect(Number.isNaN(profile.volume)).toBe(false);
      }
    }
  });

  it("cadence produces valid segments for all archetypes", () => {
    const text = "A bold move. The position shifts. Victory approaches!";
    for (const arch of ALL_ARCHETYPES) {
      const segments = injectCadence(text, arch);
      expect(segments.length).toBeGreaterThan(0);
      for (const seg of segments) {
        expect(seg.text.length).toBeGreaterThan(0);
        expect(seg.preDelayMs).toBeGreaterThanOrEqual(0);
      }
    }
  });
});
