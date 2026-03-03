# Configuration

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3456` | Fastify server port. Vite proxies to this. |

The server reads `process.env.PORT` at startup. The Vite config also reads it to configure the dev proxy.

## Vite Dev Proxy

In development, Vite proxies three paths to the Fastify backend:

```ts
// vite.config.ts
server: {
  proxy: {
    '/ws':     { target: 'http://localhost:3456', ws: true },
    '/api':    { target: 'http://localhost:3456' },
    '/health': { target: 'http://localhost:3456' },
  }
}
```

## Speed Presets

Game speed controls the delay between AI moves:

| Speed | Label | Behavior |
|-------|-------|----------|
| Slow | 🐢 | Longer pauses, more deliberation visible |
| Medium | 🏃 | Balanced pacing |
| Fast | ⚡ | Minimal delay between moves |

## Difficulty Levels

Configured in `src/difficulty.ts`:

| Level | Icon | Effect |
|-------|------|--------|
| Casual | 🌱 | Relaxed play, more variety |
| Standard | ⚔️ | Default balanced play |
| Challenging | 🔥 | Stronger, more aggressive |
| Master | 👑 | Maximum strength |

## AI Archetypes

Defined in `src/archetypes.ts`. Each archetype includes:

- **name** — Display name (e.g., "Philosopher")
- **seal** — Chinese character for the avatar (e.g., 智)
- **color** — Aura / accent color hex
- **style** — Playing style description
- **personality** — LLM system prompt fragment

## i18n Locales

Translation files live in `src/i18n/locales/`:

| File | Language | Keys |
|------|----------|------|
| `en.json` | English | 164 |
| `zh-CN.json` | 简体中文 (Simplified Chinese) | 164 |
| `zh-TW.json` | 繁體中文 (Traditional Chinese) | 164 |

Language detection order: `localStorage` → `navigator.language` → fallback `"en"`.

Storage key: `xiangqi-clash-lang`.

## PWA Configuration

Configured via `vite-plugin-pwa` in `vite.config.ts`:

- **Strategy**: Auto-update (new service worker activates on next visit)
- **Caching**: Google Fonts cached (CacheFirst), API/WS always network-only
- **Icons**: 192×192 and 512×512 PNG + maskable
- **Offline**: Custom `offline.html` fallback page

## CSS Variables

The design system uses CSS custom properties defined in `src/index.css`:

### Backgrounds
```css
--bg-primary:   #0F1117;
--bg-secondary: #1A1D27;
--bg-tertiary:  #252833;
```

### Text
```css
--text-primary:   #E4E4E7;
--text-secondary: #9499B3;
--text-tertiary:  #7B82A4;
```

### Players
```css
--player-red-primary:   #EF4444;
--player-black-primary: #A78BFA;
```

### Board
```css
--xq-board-bg:    #1A1D27;
--xq-line:        #4A5568;
--xq-river-text:  #5A8FBA;
```

### Borders
```css
--border-subtle: #2A2D3A;
```

All colors meet WCAG 2.1 AA contrast ratios against their intended backgrounds.
