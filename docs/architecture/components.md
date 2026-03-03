# React Components

Xiangqi Clash has 60+ React components organized by feature domain. All components live in `src/components/`.

## Component Hierarchy

```
App.tsx (root orchestrator)
├── Header
│   ├── LanguageSwitcher
│   ├── VoiceToggle
│   ├── ShareButton
│   └── StatsOverlay (modal)
├── Layout
│   ├── SkipToContent
│   ├── Left Panel
│   │   ├── PlayerCard (Red)
│   │   ├── MoveHistory
│   │   └── OpeningBadge
│   ├── Center
│   │   ├── XiangqiBoard
│   │   │   ├── XiangqiPiece (×32 max)
│   │   │   └── ScreenReaderAnnouncer
│   │   ├── GameControls
│   │   └── StatusBar
│   └── Right Panel
│       ├── PlayerCard (Black)
│       ├── Commentary / ChatPanel
│       ├── SpeakingIndicator
│       ├── PredictionPanel
│       └── EmojiReactions
├── GameOverlay (game end)
├── MobileTabBar (mobile only)
└── ErrorBoundary
```

## Core Game Components

### `XiangqiBoard`
The centerpiece. Renders a 9×10 Xiangqi board as SVG with:
- Board lines, palace diagonals, river text (楚河 漢界)
- Interactive squares with legal move indicators
- Last-move highlighting
- Check indicators
- Keyboard cursor (Phase 19) via `useBoardCursor`
- Touch overlay for mobile (Phase 18)

**File:** `src/components/XiangqiBoard.tsx` (~750 lines)

### `XiangqiPiece`
Individual piece rendering. Traditional circular stones with Chinese characters. Supports:
- Red and Black color schemes
- Capture animation
- Color-blind shape indicators (Phase 19)

**File:** `src/components/XiangqiPiece.tsx`

### `GameControls`
Speed selector (Slow/Medium/Fast), pause/resume, new game button. Tap-to-cycle on mobile. All labels internationalized.

**File:** `src/components/GameControls.tsx`

### `StatusBar`
Current game state: whose turn, move count, check/checkmate status, LLM connection indicator.

**File:** `src/components/StatusBar.tsx`

## Panel Components

### `Commentary` / `ChatPanel`
Real-time AI commentary with mood-colored text. `SpeakingIndicator` shows a three-bar animation when voice synthesis is active.

### `MoveHistory`
Scrolling list of moves in algebraic notation. Auto-scrolls to the latest move. Clickable entries in replay mode.

### `PlayerCard`
Archetype display: seal avatar, name, motto, aura color, mood indicator, thinking bubble, captured pieces.

### `PredictionPanel`
Win probability and suggested moves from the AI evaluation.

### `OpeningBadge`
Detected opening name with classification chip (aggressive/positional/defensive/flexible/unorthodox).

## Tournament Components

### `TournamentView`
Full-page tournament runner. Orchestrates matches, transitions, and the champion reveal.

### `TournamentBracket`
Visual bracket display. Highlights current match, shows results for completed rounds.

### `TournamentConfig`
Setup panel: pick archetypes, number of rounds, speed, difficulty.

### `ChampionScreen`
Victory celebration with particle effects and archetype-themed visuals.

### `CoinFlipAnimation`
Animated coin flip to determine which player moves first.

### `BetweenMatchTransition`
Brief interstitial between tournament matches showing matchup preview.

## Interactive Components

### `MottoEditor` / `MottoCard` / `MottoPresets`
Editable archetype mottos with content moderation and preset suggestions. `GalleryPage` displays a browsable gallery of mottos.

### `WatchPartyPanel`
Watch party controls: room code, connected viewers list, emoji reactions.

### `EmojiReactions`
Floating emoji reactions during gameplay, synchronized across watch party viewers.

### `ShareButton`
Share game link/state via Web Share API or clipboard fallback.

## Layout & Navigation

### `Layout`
Responsive layout manager with three modes:
- **Desktop** (≥1024px): 3-column grid (280px / flex / 320px)
- **Tablet** (640–1023px): Board centered + 60/40 split panels below
- **Mobile** (<640px): Board full-width + `MobileTabBar`

### `MobileTabBar`
Three tabs for mobile panel switching: 💬 Chat, 📜 Moves, ⚙️ Controls. Includes ARIA labels and swipe hints.

### `Header`
App title, sound/voice/accessibility toggles, language switcher, stats button. Compact mode on mobile.

## Accessibility Components

### `SkipToContent`
Hidden link that appears on Tab, jumps focus to `#main-board`.

### `ScreenReaderAnnouncer`
`aria-live="assertive"` region that announces board cursor position and piece information.

### `LanguageSwitcher`
Native `<select>` dropdown for switching between English, 简体中文, and 繁體中文.

## Overlay Components

### `GameOverlay` / `GameDetailOverlay`
Game-end overlay showing winner, stats summary, and play-again options.

### `StatsOverlay`
Modal with match statistics, advantage chart, and move analysis.

### `InstallPrompt`
PWA install banner that appears after repeated visits.

### `OfflineIndicator`
Visual indicator when the app detects no network connectivity.

### `ErrorBoundary`
React error boundary with fallback UI for unhandled component errors.
