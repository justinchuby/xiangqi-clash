import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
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
        },
      },
    },
  },
  server: {
    proxy: {
      "/ws": {
        target: `http://localhost:${process.env.PORT || 3001}`,
        ws: true,
        changeOrigin: true,
      },
      "/api": {
        target: `http://localhost:${process.env.PORT || 3001}`,
        changeOrigin: true,
      },
      "/health": {
        target: `http://localhost:${process.env.PORT || 3001}`,
        changeOrigin: true,
      },
    },
  },
})
