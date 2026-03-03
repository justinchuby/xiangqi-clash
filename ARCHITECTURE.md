# Xiangqi Clash — Architecture

## System Overview

```
┌──────────────────────────────────────────────────┐
│                   Browser Client                  │
│                                                    │
│  React 19 SPA (Vite 6 + Tailwind CSS 4)           │
│  ┌──────────┐ ┌───────────┐ ┌──────────────────┐  │
│  │Components│ │  Hooks    │ │  Engine (pure TS) │  │
│  │ (74 TSX) │ │ (23 hooks)│ │  (rules, eval,   │  │
│  │          │ │           │ │   tournament,     │  │
│  │          │ │           │ │   detection)      │  │
│  └──────────┘ └───────────┘ └──────────────────┘  │
│  ┌──────────┐ ┌───────────┐ ┌──────────────────┐  │
│  │  i18n    │ │   Data    │ │  Web Speech API  │  │
│  │ (3 langs)│ │ (12 types)│ │  (voice synth)   │  │
│  └──────────┘ └───────────┘ └──────────────────┘  │
├─────────────────┬────────────────────────────────┤
│    WebSocket    │         REST API               │
│  /ws            │  /api/games                     │
│  /ws/watch/:id  │  /api/leaderboard              │
│                 │  /api/mottos                    │
├─────────────────┴────────────────────────────────┤
│              Fastify Server (Node.js)             │
│  ┌───────────┐ ┌────────────┐ ┌────────────────┐ │
│  │ACP Bridge │ │Room Manager│ │  Leaderboard   │ │
│  │(LLM proxy)│ │(watch party)│ │  + Motto DB    │ │
│  └─────┬─────┘ └────────────┘ └────────────────┘ │
│        │                        ┌────────────────┐ │
│        │                        │ SQLite (better │ │
│        │                        │   -sqlite3)    │ │
│        │                        └────────────────┘ │
├────────┴─────────────────────────────────────────┤
│  Copilot CLI (copilot --acp --stdio) — optional  │
│  Provides LLM move selection + commentary         │
└──────────────────────────────────────────────────┘
```

## Client Architecture

### Directory Structure

```
src/
├── App.tsx                 # Root component — orchestrates all state + hooks
├── main.tsx                # Entry point (React root + i18n init)
├── types.ts                # Shared TypeScript types (Side, Mood, GameStatus, etc.)
├── archetypes.ts           # 5 AI archetype definitions (seal, aura, title)
├── difficulty.ts           # 4 difficulty levels with search depth config
├── components/             # 74 React components
│   ├── Layout.tsx          # 3-breakpoint responsive layout (desktop/tablet/mobile)
│   ├── Header.tsx          # App header with controls + LanguageSwitcher
│   ├── XiangqiBoard.tsx    # SVG board renderer with keyboard cursor
│   ├── PlayerCard.tsx      # AI identity, mood, thinking indicator
│   ├── Commentary.tsx      # LLM commentary + deliberation panel
│   ├── GameOverlay.tsx     # Pause / game-over overlay
│   ├── TournamentView.tsx  # Tournament bracket + match flow
│   ├── ReplayViewer.tsx    # Game replay with timeline scrubbing
│   ├── SpectatorView.tsx   # Watch party spectator interface
│   └── ...                 # 65 more specialized components
├── hooks/                  # 23 custom React hooks
├── engine/                 # 9 pure TypeScript modules (no React)
├── data/                   # 12 type definitions + static data
├── i18n/                   # i18next config + 3 locale JSON files
└── styles/                 # CSS custom properties (theme, colors)
```

### Component Hierarchy

```
<App>
├── <Header breakpoint>
│   ├── <GameControls speed isPaused>
│   ├── <VoiceToggle>
│   └── <LanguageSwitcher>
├── <Layout breakpoint>
│   ├── Left Panel (desktop)
│   │   ├── <PlayerCard player="red">
│   │   └── <Commentary entries>
│   ├── Center
│   │   ├── <SkipToContent>
│   │   ├── <OpeningBadge opening>
│   │   ├── <AdvantageBar>
│   │   ├── <XiangqiBoard>
│   │   │   ├── <BoardLines>
│   │   │   ├── <XiangqiPiece> × N
│   │   │   └── keyboard cursor (SVG circle)
│   │   └── <GameOverlay status>
│   ├── Right Panel (desktop)
│   │   ├── <PlayerCard player="black">
│   │   └── <MoveHistory moves>
│   └── <MobileTabBar> (mobile/tablet)
│       ├── Tab: Chat → <Commentary>
│       ├── Tab: Moves → <MoveHistory>
│       └── Tab: Controls → settings
├── <StatusBar>
├── <StatsOverlay>
├── <ScreenReaderAnnouncer>
└── <MilestoneToast>
```

### Custom Hooks Inventory

| Hook | Description |
|------|-------------|
| `useXiangqiGame` | Core game loop — move generation, AI turns, state machine |
| `useBoardSize` | Responsive board width (3 breakpoints, debounced ResizeObserver) |
| `useBoardCursor` | Virtual keyboard cursor for board navigation (arrow keys, Enter) |
| `useMoodState` | AI mood calculation based on material advantage and position |
| `useDeliberation` | LLM deliberation streaming state management |
| `useVoiceEngine` | Web Speech API synthesis with per-archetype voice profiles |
| `useSoundEngine` | Game sound effects (move, capture, check, game-over) |
| `useHapticEngine` | Vibration API for touch feedback on mobile |
| `useGameClock` | Fischer time control (countdown + increment) |
| `useChessClock` | Dual-clock display with active player tracking |
| `useGameAnnouncer` | Screen reader announcements (aria-live) for game events |
| `useAccessibilityPrefs` | High-contrast and color-blind mode toggle + persistence |
| `useTournament` | Tournament bracket state machine (config → semis → final → champion) |
| `useMatchHistory` | Match result recording + 50-game ring buffer |
| `useArchetypeStats` | Per-archetype W/L/D stats with matchup records |
| `usePlayerProfile` | Persistent player profile (name, favorite archetype) |
| `useLeaderboard` | REST API integration for server leaderboard |
| `useMottoGallery` | Browse, like, flag, import community mottos |
| `useHostRoom` | Create watch party rooms + broadcast game state |
| `useWatchParty` | Join/leave watch party, receive spectator events |
| `useWebSocket` | Reconnecting WebSocket with JSON message handling |
| `useAppMode` | App routing (game, replay, gallery, spectator, tournament) |
| `submitTournamentMatch` | POST tournament match results to server |

### State Management

The app uses **React hooks + prop drilling** — no external state library. Key state lives in `App.tsx`:

- **Game state**: `useXiangqiGame` manages board position, moves, turn, game result
- **UI state**: breakpoint, pause, speed, stats overlay, active tab
- **Persistent state**: localStorage for profiles, match history, voice/sound prefs, tournament state, i18n language

State flows top-down through props. Components are pure renderers — all logic lives in hooks.

## Server Architecture

### Endpoints

**REST API:**

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/health` | Health check |
| `POST` | `/api/games` | Submit game result |
| `GET` | `/api/leaderboard` | Ranked archetype standings |
| `GET` | `/api/leaderboard/matchups` | 5×5 archetype matchup grid |
| `GET` | `/api/games/recent` | Recent games feed |
| `GET` | `/api/leaderboard/:archetype/difficulties` | Per-difficulty breakdown |
| `POST` | `/api/mottos` | Submit new motto |
| `GET` | `/api/mottos` | Browse motto gallery |
| `POST` | `/api/mottos/:id/like` | Toggle like |
| `POST` | `/api/mottos/:id/flag` | Flag inappropriate motto |
| `POST` | `/api/mottos/:id/import` | Track motto import |

**WebSocket — `/ws` (game):**

| Message | Direction | Description |
|---------|-----------|-------------|
| `HELLO` | server → client | Handshake, reports ACP availability |
| `SET_MOTTOS` | client → server | Set player names, mottos, archetypes |
| `SET_GAME_CONFIG` | client → server | Configure game mode (human_vs_ai / ai_vs_ai) |
| `REQUEST_MOVE` | client → server | Request AI move via LLM (streams deliberation) |
| `REQUEST_COMMENTARY` | client → server | Request post-move commentary |
| `HUMAN_MOVE` | client → server | Validate and broadcast human move |
| `GENERATE_RIVAL` | client → server | Generate rival motto (token streaming) |
| `CREATE_ROOM` | client → server | Create watch party room |
| `MOVE_BROADCAST` | client → server | Broadcast move to spectators |

**WebSocket — `/ws/watch/:roomId` (spectator):**

| Message | Direction | Description |
|---------|-----------|-------------|
| `JOIN_ROOM` | client → server | Join watch party |
| `CHAT_MESSAGE` | bidirectional | Moderated chat |
| `SET_PREDICTION` | client → server | Predict game outcome |
| `EMOJI_REACTION` | client → server | Send emoji reaction |

### Database Schema (SQLite)

- **games** — Game results (archetypes, winner, move count, difficulty, duration)
- **leaderboard** — Aggregated W/L/D per archetype pair + difficulty + mode
- **mottos** — Community mottos (text, archetype, likes, flags, hidden state)
- **motto_interactions** — Per-client like/flag tracking (deduplication)

### ACP Bridge

The LLM integration uses **ACP (Agent Control Protocol)** via Copilot CLI:

```
Server ──spawn──▶ copilot --acp --stdio
       ◀──JSON──  { move: "h2e2", reasoning: "...", confidence: 0.8 }
```

- Spawns one long-lived child process
- Sends structured prompts with board state, legal moves, archetype personality
- Receives streaming JSON chunks (deliberation) + final move decision
- Throws error if ACP is unavailable — all moves must come from the LLM (no random fallback)

## Data Flow: Game Loop

```
1. Client: useXiangqiGame detects it's AI's turn
2. Client → Server: REQUEST_MOVE { board, side, legalMoves, archetype, mood }
3. Server: Builds prompt from template + opening preferences + personality
4. Server → ACP: Send prompt to Copilot CLI
5. ACP → Server: Streaming deliberation chunks
6. Server → Client: DELIBERATION { text } (streamed)
7. ACP → Server: Final move response { move, reasoning, confidence }
8. Server: Validates move against xiangqi-rules
9. Server → Client: MOVE { ucci, reasoning }
10. Client: Applies move, updates board, triggers sound/haptic
11. Client → Server: REQUEST_COMMENTARY { move, board }
12. Server → Client: COMMENTARY { text }
13. Client: Displays commentary, voice synthesis, auto-scroll
14. Client: Broadcasts to watch party spectators (if hosting)
15. Client: Checks for game-over conditions → next turn or end
```

## i18n Architecture

```
src/i18n/
├── index.ts           # i18next config (detection: localStorage → navigator → fallback en)
└── locales/
    ├── en.json        # 164 keys — English
    ├── zh-CN.json     # 164 keys — Simplified Chinese (简体中文)
    └── zh-TW.json     # 164 keys — Traditional Chinese (繁體中文)
```

- **Detection order**: localStorage (`xiangqi-clash-lang`) → browser language → English fallback
- **Namespace**: Single `translation` namespace (all keys in one flat-ish JSON)
- **Components**: `useTranslation()` hook → `t("key")` / `t("key", { interpolation })`
- **LanguageSwitcher**: Native `<select>` in Header (desktop) / Controls tab (mobile)

## Testing Strategy

**Framework**: Vitest + @testing-library/react + jsdom

**Test count**: 2700+ tests across 89 test files

**Test categories**:

| Category | Coverage |
|----------|----------|
| **Engine logic** | xiangqi-rules, heuristic-eval, opening detection, tournament engine |
| **Component rendering** | All major components with @testing-library/react |
| **Hook behavior** | Custom hooks with renderHook (state, side effects, persistence) |
| **Accessibility** | jest-axe audits, keyboard navigation, ARIA attributes, screen reader |
| **i18n** | Locale completeness, key parity, interpolation placeholder matching |
| **Server** | Database queries, API endpoints, WebSocket message handling, ACP parsing |
| **Integration** | Multi-component flows (game setup → play → game-over → stats) |

**Conventions**:
- Tests live next to source: `src/components/__tests__/`, `src/hooks/__tests__/`, etc.
- jsdom environment via `@vitest-environment jsdom` directive or global setup
- localStorage mocked via `vi.stubGlobal("localStorage", ...)` (Node v25 compat)
- Global i18n init via `src/test-setup.ts` (setupFiles in vite.config.ts)

## Build & Deployment

```bash
npm run build
```

Produces:
- `dist/` — Static SPA bundle (~377KB main chunk, gzipped ~119KB)
- Code-split chunks: `vendor-xiangqi`, `feature-tournament`, `feature-gallery`, `feature-replay`, `feature-spectator`
- PWA assets: `sw.js` (Workbox service worker), `manifest.json`, seal SVG icons
- Server runs standalone via `npm start` (Fastify on configured port)

**Proxy config** (dev): Vite proxies `/ws`, `/api`, `/health` to Fastify server.
