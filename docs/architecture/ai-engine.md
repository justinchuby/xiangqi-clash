# AI Engine

The AI system in Xiangqi Clash is fundamentally different from traditional chess engines. Every move is decided by a large language model, making each game a showcase of AI *personality* rather than optimal play.

## Architecture

```
Game Loop
  │
  ├─ useXiangqiGame (current position + legal moves)
  │
  ├─ useWebSocket → Server
  │                   │
  │              acp-bridge.ts
  │                   │
  │              prompt-templates.ts (builds prompt)
  │                   │
  │              LLM Provider (via ACP)
  │                   │
  │              { move, commentary, mood }
  │                   │
  │              move-validator.ts (verify legality)
  │                   │
  │              ← WebSocket response
  │
  └─ Board updates + commentary + mood
```

## No Traditional Engine

Xiangqi Clash deliberately avoids traditional chess engines:

- ❌ No Pikafish
- ❌ No minimax / alpha-beta pruning
- ❌ No opening databases (for move selection)
- ✅ `xiangqi.js` for **rule validation only** — legal move generation, check detection, game-end conditions
- ✅ Heuristic evaluation for the **advantage display** (not for move selection)

This is a design philosophy choice: the app is about watching AI personalities interact, not about optimal play.

## ACP Bridge

The `server/acp-bridge.ts` module proxies requests to the LLM provider using the ACP (Agent Communication Protocol). It:

1. Receives the game context from the WebSocket handler
2. Builds a prompt via `prompt-templates.ts`
3. Sends the request with `response_format: { type: "json" }`
4. Parses the JSON response for move, commentary, and mood
5. Returns structured data to the game loop

## Prompt System

`server/prompt-templates.ts` constructs prompts tailored to each archetype. A prompt includes:

### System Prompt
```
You are the {archetype} — {personality description}.
You are playing {color} in a game of Xiangqi (Chinese Chess).
Respond in character. Your playing style is {style}.
```

### User Prompt
```
Current position (FEN): {fen}
Legal moves: {moves}
Move history: {history}
Your mood: {mood}

Choose your move and provide commentary.
Respond as JSON: { "move": "e2e4", "commentary": "...", "mood": "..." }
```

### Response Format
```json
{
  "move": "e2e4",
  "commentary": "A solid central advance — controlling the tempo.",
  "mood": "confident"
}
```

## Archetypes

Each archetype has distinct prompt parameters that shape its behavior:

### Philosopher (智)
- **Color:** `#60A5FA` (blue)
- **Style:** Positional, patient — prefers long-term strategic advantage
- **Voice:** Low pitch (0.8), measured rate (0.9)
- **Personality:** Quotes ancient wisdom, values harmony on the board

### Tactician (勇)
- **Color:** `#FBBF24` (gold)
- **Style:** Aggressive, tempo-focused — seeks initiative and attacks
- **Voice:** Higher pitch (1.2), fast rate (1.1)
- **Personality:** Bold declarations, focused on capturing and pressure

### Scholar (文)
- **Color:** `#A78BFA` (purple)
- **Style:** Conservative, defensive — prioritizes king safety and solid structure
- **Voice:** Mid pitch (1.0), slow rate (0.85)
- **Personality:** Analytical observations, literary references

### Trickster (變)
- **Color:** `#34D399` (emerald)
- **Style:** Unpredictable, creative — unconventional moves, sacrifices
- **Voice:** Variable pitch (1.3), quick rate (1.15)
- **Personality:** Playful taunts, misdirection, unexpected humor

### General (將)
- **Color:** `#94A3B8` (silver)
- **Style:** Balanced, authoritative — adapts strategy to the position
- **Voice:** Deep pitch (0.7), steady rate (0.95)
- **Personality:** Military metaphors, commanding presence

## Difficulty Levels

Defined in `src/difficulty.ts`, difficulty modifies the LLM prompt:

| Level | Effect on Prompt |
|-------|-----------------|
| 🌱 Casual | "Play relaxed, explore interesting moves" |
| ⚔️ Standard | Default prompt — play in character |
| 🔥 Challenging | "Play your strongest, seek advantage" |
| 👑 Master | "Play at maximum strength, no mercy" |

## Move Validation

After the LLM returns a move, `server/move-validator.ts` verifies it against the legal move list from `xiangqi.js`. If the LLM returns an illegal move, the server:
1. Logs the invalid response
2. Retries with an explicit correction prompt
3. Falls back to a random legal move if retries fail

This ensures the game never breaks regardless of LLM output quality.

## Opening Book

35 classified Xiangqi openings in `src/data/`. Each opening has:
- **Name** (English + Chinese)
- **Moves** (first N moves)
- **Classification** (aggressive / positional / defensive / flexible / unorthodox)
- **Color** coding for the classification badge

The opening is detected by matching the game's initial moves against the book. `OpeningBadge` displays the result. Openings influence archetype preferences via `server/opening-preferences.ts`.

## Heuristic Evaluation

A separate evaluation engine (in `src/engine/`) scores board positions for the advantage display. This uses traditional heuristics (material count, piece positioning, king safety) but is **never** used for move selection. It feeds:
- `AdvantageBar` — real-time tilt indicator
- `AdvantageChart` — advantage over time graph
- `PredictionPanel` — win probability estimates
