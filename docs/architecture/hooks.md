# Custom Hooks

Xiangqi Clash uses 24 custom React hooks in `src/hooks/`. Each hook encapsulates a distinct domain of logic, keeping components focused on rendering.

## Game Logic

### `useXiangqiGame`
The core game state manager. Tracks:
- Current FEN position
- Move history (with notation)
- Game status (playing, paused, check, checkmate, stalemate, draw)
- Current player turn
- Captured pieces

Provides actions: `makeMove`, `resetGame`, `undoMove` (replay mode).

**File:** `src/hooks/useXiangqiGame.ts`

### `useGameClock` / `useChessClock`
Per-player time tracking with configurable time controls. `useChessClock` manages the dual-clock state; `useGameClock` handles the interval and pause/resume logic.

**Files:** `src/hooks/useGameClock.ts`, `src/hooks/useChessClock.ts`

### `useDeliberation`
Manages the AI "thinking" state. When a move is being computed, this hook provides the deliberation text (actual LLM reasoning output, not simulated). Feeds `ThinkingBubble`.

**File:** `src/hooks/useDeliberation.ts`

### `useMoodState`
Tracks each archetype's emotional state. Moods update based on game events (captures, checks, positional advantage shifts). Exposed as a reactive state that components read for styling and commentary tone.

**File:** `src/hooks/useMoodState.ts`

## Communication

### `useWebSocket`
WebSocket client using `reconnecting-websocket`. Handles:
- Connection lifecycle (connect, disconnect, reconnect)
- Message serialization/deserialization
- Server event routing to appropriate handlers

**File:** `src/hooks/useWebSocket.ts`

### `useWatchParty`
Watch party participant logic. Joins a room by code, receives synchronized game state, sends/receives emoji reactions.

**File:** `src/hooks/useWatchParty.ts`

### `useHostRoom`
Watch party host logic. Creates a room, generates a shareable room code, broadcasts game state to all connected spectators.

**File:** `src/hooks/useHostRoom.ts`

## Audio & Voice

### `useSoundEngine`
Procedural sound generation for game events (moves, captures, checks, game end). No audio file dependencies — all sounds synthesized via Web Audio API.

**File:** `src/hooks/useSoundEngine.ts`

### `useVoiceEngine`
Web Speech API integration for reading commentary aloud. Features:
- Per-archetype voice parameters (pitch, rate)
- Three-state initialization: loading → available | unavailable
- `voiceschanged` event listener for Chrome's async voice loading
- Independent of sound toggle

**File:** `src/hooks/useVoiceEngine.ts`

### `useGameAnnouncer`
Coordinates voice engine with game events for automatic announcements (check alerts, game end, dramatic moments).

**File:** `src/hooks/useGameAnnouncer.ts`

### `useHapticEngine`
Vibration API integration for mobile touch feedback. Provides tactile response on piece movement, captures, and check events.

**File:** `src/hooks/useHapticEngine.ts`

## UI & Layout

### `useBoardSize`
Responsive board sizing. Returns:
- `boardSize` — pixel dimensions for the board
- `breakpoint` — `"desktop"` | `"tablet"` | `"mobile"`

Listens to `ResizeObserver` and computes optimal board size based on viewport.

**File:** `src/hooks/useBoardSize.ts`

### `useBoardCursor`
Virtual keyboard cursor for accessible board navigation:
- Arrow keys move the cursor across the 9×10 grid
- Enter/Space triggers piece selection or move execution
- Escape deselects
- Cursor flips with board orientation
- Only visible during keyboard interaction (hides on mouse/touch)
- Builds screen reader announcements ("Red Cannon at e2")

**File:** `src/hooks/useBoardCursor.ts`

### `useAppMode`
Manages the current application view mode: game, tournament, replay, gallery, leaderboard, spectator.

**File:** `src/hooks/useAppMode.ts`

## Accessibility & Preferences

### `useAccessibilityPrefs`
Manages accessibility toggles:
- **High contrast**: Sets `data-theme="high-contrast"` on `<html>`. Auto-detects OS `prefers-contrast: more`.
- **Color-blind mode**: Sets `data-color-blind="true"` on `<html>`. Activates shape indicators on pieces.

Both preferences persist to `localStorage`.

**File:** `src/hooks/useAccessibilityPrefs.ts`

## Data & Persistence

### `useTournament`
Tournament lifecycle: bracket generation, match sequencing, result tracking, champion determination. Integrates with `submitTournamentMatch` for persistence.

**File:** `src/hooks/useTournament.ts`

### `useLeaderboard`
Fetches and caches leaderboard data from the REST API. Supports sorting by Elo, wins, and win rate.

**File:** `src/hooks/useLeaderboard.ts`

### `useMatchHistory`
Fetches match history for replay browsing. Returns paginated match records with metadata (archetypes, result, move count, opening).

**File:** `src/hooks/useMatchHistory.ts`

### `usePlayerProfile`
Fetches per-archetype statistics: games played, win rate, favorite openings, average game length.

**File:** `src/hooks/usePlayerProfile.ts`

### `useMottoGallery`
Fetches and manages the motto gallery. Handles submission, moderation status, and pagination.

**File:** `src/hooks/useMottoGallery.ts`

### `useArchetypeStats`
Aggregated statistics per archetype across all matches.

**File:** `src/hooks/useArchetypeStats.ts`

### `submitTournamentMatch`
Utility function (not a hook) that posts tournament match results to the server for leaderboard and Elo updates.

**File:** `src/hooks/submitTournamentMatch.ts`
