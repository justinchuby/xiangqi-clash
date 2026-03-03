# Architecture Overview

Xiangqi Clash is a full-stack TypeScript application with a React frontend and Fastify backend, connected via WebSocket for real-time game state synchronization.

## High-Level Architecture

```
┌─────────────────────────────────────────────────┐
│                  Browser (React)                 │
│                                                  │
│  ┌──────────┐  ┌───────────┐  ┌──────────────┐  │
│  │  Board    │  │  Panels   │  │  Controls    │  │
│  │  + Pieces │  │  + Chat   │  │  + Settings  │  │
│  └────┬─────┘  └─────┬─────┘  └──────┬───────┘  │
│       └───────────────┼───────────────┘          │
│                       │                          │
│              ┌────────┴────────┐                 │
│              │   App.tsx       │                 │
│              │   (orchestrator)│                 │
│              └────────┬────────┘                 │
│                       │ hooks                    │
│       ┌───────────────┼───────────────┐          │
│       │               │               │          │
│  useXiangqiGame  useWebSocket  useTournament     │
│                       │                          │
└───────────────────────┼──────────────────────────┘
                        │ WebSocket + REST
┌───────────────────────┼──────────────────────────┐
│              Fastify Server                      │
│                       │                          │
│  ┌────────────┐ ┌─────┴──────┐ ┌─────────────┐  │
│  │ WebSocket  │ │ REST API   │ │ ACP Bridge  │  │
│  │ (game sync)│ │ /api/*     │ │ (LLM proxy) │  │
│  └────────────┘ └────────────┘ └──────┬──────┘  │
│                                       │          │
│  ┌────────────┐ ┌────────────┐        │          │
│  │ SQLite DB  │ │ Room Mgr   │   LLM Provider   │
│  │ (scores)   │ │ (parties)  │                   │
│  └────────────┘ └────────────┘                   │
└──────────────────────────────────────────────────┘
```

## Key Design Decisions

### Pure LLM for Moves

Every move in Xiangqi Clash is decided by a large language model. There is no Pikafish, no minimax, no traditional chess engine. The `xiangqi.js` library is used **only** for rule validation (legal move generation, check detection, game-end conditions). This is a deliberate choice — the app is about watching AI *personalities* play, not optimal play.

### WebSocket-First Communication

Game state flows over WebSocket for real-time updates. REST endpoints handle CRUD operations (leaderboard queries, motto management). The Vite dev server proxies both `/ws` and `/api` to the Fastify backend.

### Component-per-Feature Architecture

Each major feature maps to one or more dedicated components and a custom hook:

| Feature | Component(s) | Hook(s) |
|---------|-------------|---------|
| Game | `XiangqiBoard`, `XiangqiPiece` | `useXiangqiGame` |
| Commentary | `Commentary`, `ChatPanel` | — |
| Sound | — | `useSoundEngine` |
| Voice | `VoiceToggle`, `SpeakingIndicator` | `useVoiceEngine` |
| Tournament | `TournamentView`, `TournamentBracket` | `useTournament` |
| Replay | `ReplayViewer`, `MoveListPanel` | — |
| Watch Party | `WatchPartyPanel` | `useWatchParty`, `useHostRoom` |
| Mobile | `MobileTabBar`, `Layout` | `useBoardSize` |
| Accessibility | `SkipToContent`, `ScreenReaderAnnouncer` | `useAccessibilityPrefs`, `useBoardCursor` |

### Code Splitting

Vite splits the bundle by feature using manual chunks in `vite.config.ts`:

```
vendor-xiangqi     — xiangqi rules + heuristic evaluation
feature-tournament — TournamentView, bracket, champion
feature-gallery    — GalleryPage, motto browser
feature-replay     — ReplayViewer, move list
feature-spectator  — SpectatorView
feature-stats      — StatsOverlay, charts
feature-motto      — MottoEditor, presets
```

The main chunk (~444 KB) contains the core game UI. Feature chunks load on demand.

### CSS Variable Design System

All colors, spacing, and theming use CSS custom properties defined in `src/index.css`. This enables:
- Dark theme (default)
- High-contrast theme (accessibility)
- Per-archetype accent colors
- Consistent styling without Tailwind `@apply` overuse

### No Fake Animations

A project-wide directive: no simulated word-by-word typing, no post-hoc chunking with artificial delays. CSS transitions mark real state changes. The adaptive delay system provides honest pacing based on actual LLM response times.

## Data Flow

```
User clicks "New Game"
  → GameControls dispatches action
  → useXiangqiGame resets state
  → useWebSocket sends game_start
  → Server picks archetypes
  → Server calls ACP bridge for first move
  → LLM returns { move, commentary, mood }
  → Server validates move via xiangqi.js
  → Server broadcasts via WebSocket
  → useWebSocket receives update
  → useXiangqiGame applies move
  → XiangqiBoard animates piece
  → Commentary shows AI analysis
  → useSoundEngine plays move sound
  → useVoiceEngine speaks commentary
  → useMoodState updates archetype emotion
  → Next player's turn begins
```
