/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      workbox: {
        // Cache static assets (JS, CSS, fonts, icons, SVGs)
        globPatterns: ['**/*.{js,css,html,svg,png,woff,woff2}'],
        // Network-first for API calls — never cache LLM responses
        navigateFallback: '/index.html',
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts',
              expiration: { maxEntries: 10, maxAgeSeconds: 365 * 24 * 60 * 60 },
            },
          },
          {
            // Never cache API or WebSocket calls
            urlPattern: /\/(api|ws|health)\/.*/i,
            handler: 'NetworkOnly',
          },
        ],
      },
      manifest: false, // Using static public/manifest.json
      devOptions: {
        enabled: false, // Don't run SW in dev mode
      },
    }),
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          if (id.includes('xiangqi-rules') || id.includes('heuristic-eval')) {
            return 'vendor-xiangqi';
          }
          if (id.includes('TournamentView') || id.includes('TournamentConfig') ||
              id.includes('TournamentBracket') || id.includes('ChampionScreen') ||
              id.includes('BetweenMatchTransition') || id.includes('CoinFlipAnimation') ||
              id.includes('TournamentHeader') || id.includes('TournamentResumePrompt') ||
              id.includes('AbandonTournamentDialog')) {
            return 'feature-tournament';
          }
          if (id.includes('GalleryPage')) return 'feature-gallery';
          if (id.includes('ReplayViewer') || id.includes('MoveListPanel')) return 'feature-replay';
          if (id.includes('SpectatorView')) return 'feature-spectator';
          if (id.includes('StatsOverlay')) return 'feature-stats';
          if (id.includes('MottoEditor') || id.includes('MottoPresets')) return 'feature-motto';
        },
      },
    },
  },
  server: {
    proxy: {
      "/ws": {
        target: `http://localhost:${process.env.PORT || 3456}`,
        ws: true,
        changeOrigin: true,
      },
      "/api": {
        target: `http://localhost:${process.env.PORT || 3456}`,
        changeOrigin: true,
      },
      "/health": {
        target: `http://localhost:${process.env.PORT || 3456}`,
        changeOrigin: true,
      },
    },
  },
  test: {
    setupFiles: ['./src/test-setup.ts'],
  },
})
