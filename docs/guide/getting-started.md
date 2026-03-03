# Getting Started

## Prerequisites

- **Node.js** ≥ 20
- **npm** ≥ 10
- An LLM provider accessible via the ACP bridge (or use engine-only mode)

## Install

```bash
git clone <repo-url> xiangqi-clash
cd xiangqi-clash
npm install
```

## Development

Start both the Fastify server and Vite dev server concurrently:

```bash
npm run dev
```

This runs:
- **Vite** dev server on `http://localhost:5173` (with HMR)
- **Fastify** backend on `http://localhost:3456` (WebSocket + REST API)

Vite proxies `/ws`, `/api`, and `/health` to the Fastify server automatically.

### Client Only

```bash
npm run dev:client   # Vite only, no backend
```

### Server Only

```bash
npm run server       # Fastify server via tsx
```

## Build

```bash
npm run build        # TypeScript check + Vite production build
```

Output lands in `dist/`. The build produces:
- A main chunk (~444 KB) with core UI
- Code-split feature chunks: `feature-tournament`, `feature-gallery`, `feature-replay`, `feature-spectator`, `feature-stats`, `feature-motto`
- A `vendor-xiangqi` chunk for the rules engine
- PWA service worker and offline fallback

## Test

```bash
npm run test         # Vitest — run all 2700+ tests
npm run test:watch   # Vitest in watch mode
```

Tests use **jsdom** with `@testing-library/react` and `jest-axe` for accessibility assertions.

## Preview Production Build

```bash
npm run preview      # Serve the dist/ folder locally
```

## Project Structure

```
xiangqi-clash/
├── src/
│   ├── App.tsx              # Root component — game orchestration
│   ├── main.tsx             # React entry point
│   ├── index.css            # Global styles + CSS variables
│   ├── archetypes.ts        # AI archetype definitions
│   ├── difficulty.ts        # Difficulty presets
│   ├── types.ts             # Shared TypeScript types
│   ├── components/          # 60+ React components
│   ├── hooks/               # 24 custom hooks
│   ├── engine/              # Xiangqi rules + evaluation
│   ├── data/                # Static data (openings, etc.)
│   ├── i18n/                # Internationalization (3 locales)
│   └── styles/              # Additional style modules
├── server/
│   ├── index.ts             # Fastify entry (WS + REST)
│   ├── websocket.ts         # WebSocket message handling
│   ├── acp-bridge.ts        # LLM proxy (ACP)
│   ├── room-manager.ts      # Watch party rooms
│   ├── database.ts          # SQLite (better-sqlite3)
│   ├── leaderboard-routes.ts
│   ├── motto-routes.ts
│   └── ...
├── docs/                    # This documentation site
├── public/                  # Static assets + PWA icons
├── vite.config.ts           # Vite + Tailwind + PWA config
├── tsconfig.json
└── package.json
```
