# Server API

The Xiangqi Clash backend is a **Fastify** server (`server/index.ts`) providing WebSocket game synchronization, REST endpoints, and LLM integration. It uses **better-sqlite3** for persistence.

## Server Architecture

```
server/
├── index.ts              # Entry point — Fastify setup, route registration
├── websocket.ts          # WebSocket message handling
├── acp-bridge.ts         # LLM proxy (ACP protocol)
├── room-manager.ts       # Watch party room lifecycle
├── spectator-ws.ts       # Spectator WebSocket connections
├── database.ts           # SQLite schema + queries
├── leaderboard-routes.ts # GET /api/leaderboard, POST /api/match
├── motto-routes.ts       # CRUD /api/mottos
├── move-validator.ts     # xiangqi.js validation wrapper
├── chat-moderation.ts    # Content filtering for chat
├── motto-moderation.ts   # Content filtering for mottos
├── difficulty.ts         # Difficulty preset logic
├── opening-preferences.ts# Opening book selection
├── prompt-templates.ts   # LLM system/user prompts per archetype
└── rate-limiter.ts       # API rate limiting
```

## WebSocket Protocol

**Endpoint:** `ws://localhost:3456/ws`

The WebSocket connection is the primary real-time channel. Messages are JSON-encoded with a `type` field.

### Client → Server Messages

| Type | Payload | Description |
|------|---------|-------------|
| `game_start` | `{ redArchetype, blackArchetype, difficulty, speed }` | Start a new game |
| `game_pause` | — | Pause the current game |
| `game_resume` | — | Resume the paused game |
| `speed_change` | `{ speed: "slow" \| "medium" \| "fast" }` | Change game pacing |
| `room_create` | — | Create a watch party room |
| `room_join` | `{ roomCode }` | Join an existing room |
| `room_leave` | — | Leave the current room |
| `emoji_reaction` | `{ emoji }` | Send an emoji reaction |

### Server → Client Messages

| Type | Payload | Description |
|------|---------|-------------|
| `game_state` | `{ fen, turn, moveHistory, status, ... }` | Full game state update |
| `move` | `{ from, to, piece, capture?, commentary, mood }` | A move was made |
| `commentary` | `{ text, archetype, mood }` | Commentary update |
| `thinking` | `{ archetype, text }` | AI deliberation in progress |
| `game_end` | `{ winner, reason, stats }` | Game over |
| `room_created` | `{ roomCode }` | Watch party room ready |
| `room_joined` | `{ viewers }` | Successfully joined a room |
| `viewer_update` | `{ count }` | Viewer count changed |
| `emoji` | `{ emoji, from }` | Emoji reaction broadcast |
| `error` | `{ message }` | Error notification |

## REST Endpoints

### Health Check

```
GET /health
→ { status: "ok" }
```

### Leaderboard

```
GET /api/leaderboard
→ [{ archetype, elo, wins, losses, draws, winRate }]

GET /api/leaderboard/:archetype
→ { archetype, elo, wins, losses, draws, matchHistory }

POST /api/match
← { red, black, winner, moves, opening }
→ { success: true, updatedElo: { red, black } }
```

### Mottos

```
GET /api/mottos
→ [{ id, archetype, text, author, createdAt }]

GET /api/mottos/:archetype
→ [{ id, text, author, createdAt }]

POST /api/mottos
← { archetype, text }
→ { id, archetype, text, createdAt }

DELETE /api/mottos/:id
→ { success: true }
```

## Database Schema

SQLite database at `server/xiangqi.db`:

### `matches` table
| Column | Type | Description |
|--------|------|-------------|
| id | INTEGER PRIMARY KEY | Auto-increment |
| red_archetype | TEXT | Red player archetype name |
| black_archetype | TEXT | Black player archetype name |
| winner | TEXT | "red", "black", or "draw" |
| reason | TEXT | checkmate, stalemate, timeout, etc. |
| moves | INTEGER | Total move count |
| opening | TEXT | Detected opening name |
| created_at | DATETIME | Match timestamp |

### `leaderboard` table
| Column | Type | Description |
|--------|------|-------------|
| archetype | TEXT PRIMARY KEY | Archetype name |
| elo | REAL | Current Elo rating |
| wins | INTEGER | Total wins |
| losses | INTEGER | Total losses |
| draws | INTEGER | Total draws |

### `mottos` table
| Column | Type | Description |
|--------|------|-------------|
| id | INTEGER PRIMARY KEY | Auto-increment |
| archetype | TEXT | Associated archetype |
| text | TEXT | Motto content |
| author | TEXT | Submitter (optional) |
| created_at | DATETIME | Submission timestamp |

## Rate Limiting

Implemented in `server/rate-limiter.ts`. Limits:
- **API endpoints**: Configurable per-route limits
- **WebSocket messages**: Throttled to prevent spam
- **Motto submissions**: Rate-limited to prevent abuse

## Content Moderation

Both `chat-moderation.ts` and `motto-moderation.ts` filter user-generated content for:
- Profanity and offensive language
- Excessive length
- Spam patterns
