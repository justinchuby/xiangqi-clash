/**
 * Mood state machine — maps LLM confidence + material to mood.
 *
 * Designer spec (5+1 states):
 *   😎 confident (>0.8)
 *   🤔 focused (0.6-0.8)
 *   😐 neutral (0.4-0.6)
 *   😰 nervous (0.2-0.4)
 *   😱 desperate (<0.2)
 *   😏 overconfident: confidence >0.7 AND material disadvantage ≥90cp
 *
 * Material is from the player's perspective (positive = ahead, negative = behind).
 * Overconfident threshold: 90cp = one Chariot of material loss.
 */

import type { Mood } from "../types";

/** Overconfident triggers when confidence is high but material is bad */
const OVERCONFIDENT_CONFIDENCE_THRESHOLD = 0.7;
const OVERCONFIDENT_MATERIAL_THRESHOLD = -90;

export interface MoodState {
  name: Mood;
  emoji: string;
  label: string;
  color: string;
  barPercent: number;
}

const MOOD_EMOJI: Record<Mood, string> = {
  confident: "😎",
  focused: "🤔",
  neutral: "😐",
  nervous: "😰",
  desperate: "😱",
  overconfident: "😏",
};

const MOOD_LABEL: Record<Mood, string> = {
  confident: "Confident",
  focused: "Focused",
  neutral: "Neutral",
  nervous: "Nervous",
  desperate: "Desperate",
  overconfident: "Overconfident",
};

const MOOD_COLOR: Record<Mood, string> = {
  confident: "var(--mood-confident)",
  focused: "var(--mood-focused)",
  neutral: "var(--mood-neutral)",
  nervous: "var(--mood-nervous)",
  desperate: "var(--mood-desperate)",
  overconfident: "var(--mood-overconfident)",
};

const MOOD_BAR_PERCENT: Record<Mood, number> = {
  confident: 90,
  focused: 70,
  neutral: 50,
  nervous: 30,
  desperate: 10,
  overconfident: 80,
};

/**
 * Compute mood from LLM confidence and material advantage.
 *
 * @param confidence LLM self-reported confidence (0.0-1.0)
 * @param materialDiff Material from this player's perspective (centipawns, positive = ahead)
 */
export function getMood(confidence: number, materialDiff: number): MoodState {
  let name: Mood;

  // Overconfident: high confidence despite losing material (dramatic irony)
  if (
    confidence > OVERCONFIDENT_CONFIDENCE_THRESHOLD &&
    materialDiff <= OVERCONFIDENT_MATERIAL_THRESHOLD
  ) {
    name = "overconfident";
  } else if (confidence > 0.8) {
    name = "confident";
  } else if (confidence > 0.6) {
    name = "focused";
  } else if (confidence > 0.4) {
    name = "neutral";
  } else if (confidence > 0.2) {
    name = "nervous";
  } else {
    name = "desperate";
  }

  return {
    name,
    emoji: MOOD_EMOJI[name],
    label: MOOD_LABEL[name],
    color: MOOD_COLOR[name],
    barPercent: MOOD_BAR_PERCENT[name],
  };
}
