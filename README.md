<div align="center">

# ⚔ Xiangqi Clash

**AI-vs-AI Chinese Chess with LLM Commentary**

[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178c6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-19-61dafb?logo=react&logoColor=white)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-6-646cff?logo=vite&logoColor=white)](https://vite.dev/)
[![Tests](https://img.shields.io/badge/tests-2700%2B-brightgreen)](#testing)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

</div>

Xiangqi Clash is a spectator Chinese Chess (象棋) app where AI archetypes with distinct
personalities battle each other while an LLM provides real-time move commentary, deliberation
streaming, and dramatic narration. Play human-vs-AI, watch AI-vs-AI, host watch parties, run
tournaments, and explore an opening book — all with full i18n, keyboard accessibility, and PWA support.

---

## ✨ Features

### Core Game
- **Complete Xiangqi rules engine** — legal move generation, check/checkmate detection, draw conditions (stalemate, repetition, insufficient material)
- **5 AI archetypes** — Philosopher (哲), Tactician (兵), Scholar (書), Trickster (詭), General (將) — each with unique play style, heuristic weights, and personality
- **Human vs AI mode** — play as any archetype against AI opponents with Fischer time control
- **4 difficulty levels** — Casual, Standard, Challenging, Master (adjusts search depth and evaluation)

### LLM Commentary
- **Live deliberation streaming** — watch the AI "think" in real-time via ACP bridge to Copilot CLI
- **Post-move commentary** — personality-driven analysis after each move
- **Opening preferences** — archetype-specific opening book affinities injected into LLM prompts
- **Fallback commentary** — template-based commentary for post-move analysis when LLM response is delayed

### Opening Book
- **40 recognized Xiangqi openings** — Central Cannon, Screen Horse, Angel's Pawn, Same Direction Cannon, and more
- **Trie-based detection** — real-time opening recognition as moves are played
- **Bilingual display** — English + Chinese names (中炮 / 屏風馬 / 仙人指路)
- **Archetype affinity** — shows whether an opening is Favored 💪 or Unfamiliar ⚡ for each archetype

### Voice Narration
- **Web Speech API synthesis** — per-archetype voice profiles (pitch, rate, volume)
- **Mood-responsive** — voice cadence adjusts with AI confidence (confident → desperate)
- **Dramatic pauses** — silence before critical moves, cadence injection for emphasis

### Tournament Mode
- **4-archetype bracket** — semi-finals → final → champion, with seeded matchups based on win rate
- **Draw resolution** — rematch on first draw, coin flip animation on second
- **localStorage persistence** — resume interrupted tournaments
- **Between-match transitions** — animated bracket updates, champion celebration screen

### Multiplayer & Social
- **Watch party** — WebSocket-based room hosting, spectators see moves in real-time
- **Live chat** — moderated chat with emoji reactions (🔥👏😲😂💀)
- **Prediction panel** — spectators predict winner before game ends
- **Motto gallery** — community-curated player mottos with likes, flags, import tracking
- **Share button** — share game replays via URL

### Game History & Stats
- **Replay viewer** — timeline scrubbing, move-by-move playback with commentary
- **Replay codec** — compact URL-safe encoding for sharing (pako compression + base64)
- **Leaderboard** — Elo-style rankings with 5×5 archetype matchup grid
- **Match history** — recent games feed, per-difficulty stats, nemesis insights
- **Milestones** — achievement system (first win, 10-game streak, etc.)

### Accessibility & i18n
- **3 languages** — English, 简体中文, 繁體中文 (164 translation keys)
- **Virtual keyboard cursor** — arrow key navigation on the 9×10 board with pulsing ring indicator
- **Screen reader** — aria-live announcements for moves, captures, check, game state
- **Skip-to-content** — Tab-accessible skip link to the board
- **High-contrast mode** — OS auto-detect (`prefers-contrast: more`) + manual toggle
- **Color-blind mode** — shape indicators on pieces

### Progressive Web App
- **Installable** — PWA manifest with 將 seal icons
- **Offline support** — service worker with precaching (19 assets) + CacheFirst fonts
- **Install prompt** — custom in-app install banner

### Responsive Design
- **3 breakpoints** — mobile (<640px), tablet (640–1023px), desktop (≥1024px)
- **Debounced board scaling** — ResizeObserver with 150ms debounce, 288–500px range
- **Touch targets** — 44×44px minimum on all interactive elements
- **Mobile tab bar** — Chat / Moves / Controls tabs with ARIA tablist
- **Haptic feedback** — Vibration API for captures, checks, game-over events

---

## 🛠 Tech Stack

| Layer | Technology |
|-------|-----------|
| **Frontend** | React 19, TypeScript 5, Vite 6, Tailwind CSS 4 |
| **Game Engine** | [elephantops](https://www.npmjs.com/package/elephantops) (Xiangqi rules + heuristic eval) |
| **Server** | Fastify, WebSocket (`@fastify/websocket`), better-sqlite3 |
| **LLM** | ACP bridge → Copilot CLI (`copilot --acp --stdio`) |
| **Voice** | Web Speech API (SpeechSynthesis) |
| **i18n** | react-i18next, i18next, browser language detection |
| **PWA** | vite-plugin-pwa, Workbox |
| **Testing** | Vitest, @testing-library/react, jsdom, jest-axe |

---

## 🚀 Getting Started

### Prerequisites

- **Node.js** 18+ (20+ recommended)
- **npm** 9+
- **GitHub Copilot CLI** (**required** — powers all AI move generation and commentary)

### Install & Run

```bash
# Clone and install
git clone https://github.com/justinchuby/xiangqi-clash.git
cd xiangqi-clash
npm install

# Start both server (port 3456) and client (port 5173)
npm run dev

# Or start separately
npm run server       # Fastify server on :3456
npm run dev:client   # Vite dev server on :5173
```

### Build for Production

```bash
npm run build    # TypeScript check + Vite build + PWA generation
npm run preview  # Preview production build locally
npm start        # Start production server
```

### Run Tests

```bash
npm test          # Run all 2700+ tests
npm run test:watch  # Watch mode
```

---

## ⚙️ Configuration

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3456` | Server listen port |
| `DB_PATH` | `./server/` | SQLite database directory |

The LLM integration uses the **ACP bridge** which spawns `copilot --acp --stdio` as a child
process. **Copilot CLI is required for gameplay** — all move generation and commentary comes
from the LLM. If Copilot CLI is not installed or not authenticated, the app will display an
error after 3 retry attempts with a message to check the connection.

---

## 📐 Architecture

See **[ARCHITECTURE.md](ARCHITECTURE.md)** for the full system design, component hierarchy,
hook inventory, data flow, and testing strategy.

**Quick overview:**

```
┌─────────────────────────────────────┐
│           React SPA (Vite)          │
│  Components · Hooks · Engine · i18n │
├──────────────┬──────────────────────┤
│   WebSocket  │     REST API         │
│  /ws  /ws/watch/:id  │  /api/*     │
├──────────────┴──────────────────────┤
│         Fastify Server              │
│  ACP Bridge · Rooms · Leaderboard   │
├─────────────────────────────────────┤
│  SQLite (games, leaderboard, mottos)│
├─────────────────────────────────────┤
│  Copilot CLI (ACP) ← optional LLM  │
└─────────────────────────────────────┘
```

---

## 🤝 Contributing

1. Fork the repo and create a feature branch
2. Run `npm test` to ensure the test suite passes
3. Follow existing code style and patterns (see ARCHITECTURE.md)
4. Submit a PR with a clear description of your changes

All components include comprehensive tests. New features should include tests that cover:
- Component rendering and user interaction
- Hook behavior and state management
- Edge cases and error handling

---

## 📄 License

MIT — see [LICENSE](LICENSE) for details.

---

<div align="center">

**Built with ♟️ by a multi-agent AI crew coordinated through [flightdeck](https://github.com/justinchuby/flightdeck)**

</div>

