/**
 * Nemesis insight templates — archetype-pair advice for losing matchups.
 *
 * Keyed by "yourArchetype-vs-aiArchetype". Each insight explains WHY you
 * struggle and suggests a counter-strategy. Character-authentic tone.
 */

import type { ArchetypeId } from "../archetypes";

const INSIGHTS: Record<string, string> = {
  // Philosopher losing to...
  "philosopher-vs-tactician":
    "The Tactician overwhelms your patience with tempo. Match aggression with aggression early — don't let them dictate the pace.",
  "philosopher-vs-scholar":
    "The Scholar out-defends your positional play. Push for decisive attacks before they solidify — patience has a ceiling.",
  "philosopher-vs-trickster":
    "The Trickster thrives when you play predictably. Vary your openings — surprise the one who lives on surprise.",
  "philosopher-vs-general":
    "The General adapts faster than you commit. Force them into unfamiliar territory — don't let them play their game.",

  // Tactician losing to...
  "tactician-vs-philosopher":
    "The Philosopher absorbs your attacks like water. Feint on one flank, strike on the other — don't telegraph your threats.",
  "tactician-vs-scholar":
    "The Scholar values every piece you sacrifice. Make your sacrifices count — two threats at once overwhelm cautious defense.",
  "tactician-vs-trickster":
    "The Trickster out-chaoses you. Maintain structure even while attacking — chaos without calculation is just noise.",
  "tactician-vs-general":
    "The General matches your tempo and outlasts you. Escalate faster — commit fully before they adapt.",

  // Scholar losing to...
  "scholar-vs-philosopher":
    "The Philosopher out-positions your defense. Counterattack when they overextend — pure defense invites slow suffocation.",
  "scholar-vs-tactician":
    "The Tactician breaks through your careful defenses with brute force. Build active defense — threaten while you protect.",
  "scholar-vs-trickster":
    "The Trickster creates chaos you can't analyze fast enough. Simplify the position — trade pieces and reduce their tricks.",
  "scholar-vs-general":
    "The General exploits your passivity. Take initiative in the midgame — waiting forever plays into balanced strength.",

  // Trickster losing to...
  "trickster-vs-philosopher":
    "The Philosopher sees through your tricks with calm analysis. Layer your traps deeper — one surprise isn't enough.",
  "trickster-vs-tactician":
    "The Tactician punishes your gambits with pure speed. Make your chaos structured — wild play needs a backbone.",
  "trickster-vs-scholar":
    "The Scholar refuses to engage with your tricks. Force exchanges that break their formation — make them come to you.",
  "trickster-vs-general":
    "The General adapts to your unpredictability. Switch between chaos and order — be unpredictable about being unpredictable.",

  // General losing to...
  "general-vs-philosopher":
    "The Philosopher out-plans your adaptability. Commit to an aggressive plan early — flexibility without conviction is weakness.",
  "general-vs-tactician":
    "The Tactician overwhelms your balanced approach. Match their tempo or collapse the center — half-measures don't work.",
  "general-vs-scholar":
    "The Scholar outlasts your balanced play with superior endgame technique. Push for midgame decisions — avoid the endgame grind.",
  "general-vs-trickster":
    "The Trickster disrupts your balance with unexpected moves. Maintain your structure and punish overextension — discipline beats chaos.",
};

/** Get nemesis insight for a matchup. Returns null if no insight exists. */
export function getNemesisInsight(
  playerArchetype: ArchetypeId,
  aiArchetype: ArchetypeId,
): string | null {
  if (playerArchetype === aiArchetype) return null;
  const key = `${playerArchetype}-vs-${aiArchetype}`;
  return INSIGHTS[key] ?? null;
}

/** Get all available insight keys (for testing) */
export function getInsightKeys(): string[] {
  return Object.keys(INSIGHTS);
}
