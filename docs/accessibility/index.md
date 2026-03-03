# Accessibility & Internationalization

Xiangqi Clash is built to WCAG 2.1 AA standards with comprehensive keyboard navigation, screen reader support, and full internationalization in three languages.

## Keyboard Navigation

### Board Cursor

The `useBoardCursor` hook provides a virtual keyboard cursor for the 9×10 Xiangqi board:

| Key | Action |
|-----|--------|
| **Arrow keys** | Move cursor across the board grid |
| **Enter / Space** | Select piece or execute move |
| **Escape** | Deselect current piece |

The cursor renders as a pulsing red ring (`@keyframes cursor-pulse`, 1.5s cycle) on the focused intersection. It's **only visible during keyboard interaction** — mouse or touch input hides it instantly, preventing visual clutter for non-keyboard users.

When the board is flipped, arrow key directions reverse to maintain spatial consistency.

**Screen reader integration:** Each cursor movement triggers an announcement via `ScreenReaderAnnouncer`: *"Red Cannon at e2"* or *"Empty at d5"*.

### Skip-to-Content

A `SkipToContent` link appears as the first focusable element on Tab. It jumps focus directly to the board (`#main-board`), bypassing the header controls. The link is visually hidden until focused, then slides into view at the top of the page.

### Focus Indicators

All interactive elements show a visible focus ring when navigated via keyboard:

```css
:focus-visible {
  outline: none;
  box-shadow: 0 0 0 2px var(--player-red-primary);
}
```

The `box-shadow` approach (vs. `outline`) respects `border-radius` and provides consistent appearance across all elements.

### Tab Order

Interactive elements follow a logical tab order:
1. Skip-to-content link
2. Header controls (sound, voice, accessibility toggles, language)
3. Game board
4. Side panel controls
5. Game controls (speed, pause, new game)

## Screen Reader Support

### Announcements

`ScreenReaderAnnouncer` uses `aria-live="assertive"` to announce:
- Board cursor position and piece identity
- Move execution ("Red Cannon moves from e2 to e5")
- Captures ("captures Black Horse")
- Check and checkmate alerts
- Game status changes

### ARIA Labels

All interactive elements include descriptive `aria-label` attributes:
- Accessibility toggles: `aria-pressed` for toggle state
- Speed controls: current speed announced
- Language switcher: `aria-label="Select language"`
- Board: `aria-label="Xiangqi game board"`

### Semantic Structure

- `<header>` for app chrome
- `<main>` for game content
- `<aside>` for side panels
- `<footer>` for status bar
- Heading hierarchy (`h1` → `h2` → `h3`) for panel titles

## Visual Accessibility

### High-Contrast Mode

Activated two ways:
1. **Automatic:** Detects OS-level `prefers-contrast: more` media query
2. **Manual:** ◑ toggle button in the header

High-contrast theme overrides all CSS variables:
- Backgrounds → pure black (`#000`, `#111`, `#1A1A`)
- Text → pure white (`#FFF`, `#E0E0`, `#C0C0`)
- Borders → visible gray (`#555`)
- Board lines → gold (`#FFD700`)
- Red pieces → bright red (`#FF3333`)

### Color-Blind Mode

Activated via the 👁 toggle in the header. Adds geometric shape indicators to pieces:
- **Red pieces:** Circle overlay
- **Black pieces:** Rounded square overlay

This ensures pieces are distinguishable without relying on color alone.

### Contrast Ratios

All text colors meet WCAG AA minimums (4.5:1 for normal text, 3:1 for large text):

| Element | Color | Background | Ratio |
|---------|-------|------------|-------|
| Primary text | `#E4E4E7` | `#0F1117` | 13.2:1 |
| Secondary text | `#9499B3` | `#0F1117` | 6.8:1 |
| Tertiary text | `#7B82A4` | `#0F1117` | 5.0:1 |
| River text | `#5A8FBA` | river bg | 5.1:1 |

## Touch Accessibility

All interactive elements meet the 44×44px minimum touch target (WCAG 2.5.5). On mobile:
- Buttons: `min-h-[44px] min-w-[44px]`
- Header toggles: 44×44px tap areas
- Board intersections: Touch overlay with enlarged hit zones
- `touch-action: manipulation` prevents unwanted zoom/scroll

## Internationalization (i18n)

### Setup

Built on `react-i18next` with `i18next-browser-languagedetector`:

```
src/i18n/
├── index.ts          # i18next configuration
└── locales/
    ├── en.json       # English (164 keys)
    ├── zh-CN.json    # 简体中文 Simplified Chinese (164 keys)
    └── zh-TW.json    # 繁體中文 Traditional Chinese (164 keys)
```

### Language Detection

Detection order:
1. `localStorage` key `xiangqi-clash-lang`
2. `navigator.language`
3. Fallback: `"en"`

### Language Switcher

A native `<select>` element in the header displays languages in their native script:
- English
- 简体中文
- 繁體中文

Using a native `<select>` (vs. a custom dropdown) ensures maximum accessibility — it works with screen readers, keyboard navigation, and mobile OS-level pickers out of the box.

### Translation Coverage

All user-visible text is translated across 18 namespaces:

| Namespace | Example Keys |
|-----------|-------------|
| `app` | title, titleShort |
| `header` | engineOnly, stats, toggleSound |
| `controls` | slow, medium, fast, resume, pause, newGame |
| `status` | playing, paused, check, checkmate, stalemate |
| `gameOver` | victory, defeat, draw |
| `mood` | confident, anxious, amused, frustrated |
| `player` | captured, motto, thinking |
| `commentary` | analyzing, reacting |
| `archetype` | philosopher, tactician, scholar, trickster, general |
| `difficulty` | casual, standard, challenging, master |
| `voice` | enable, disable, speaking, unavailable |
| `a11y` | skipToBoard, pieceAt, emptyAt, moveTo |

Chinese translations use correct Xiangqi terminology:
- 将军 (check), 将杀 (checkmate), 困毙 (stalemate)
- 哲学家 (Philosopher), 战术家 (Tactician), 学者 (Scholar), 诡计师 (Trickster), 将军 (General)

## Testing

Accessibility is tested at multiple levels:

- **Unit tests:** Component-level tests verify ARIA attributes, keyboard handlers, and screen reader announcements
- **Integration tests:** Full-page tests verify tab order, focus management, and language switching
- **`jest-axe`:** Automated WCAG violation detection on rendered components
- **Manual testing:** Keyboard-only navigation, screen reader verification, contrast checks

Phase 19 added 142 new tests (2570 → 2712) covering all accessibility features.
