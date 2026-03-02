/**
 * Game setup — simple start screen for Phase 1.
 *
 * Both players are AI with default config. Centered "Start Game" button
 * on the board background. Clicking starts the auto-play game loop.
 */

export interface GameSetupProps {
  onStartGame: () => void;
}

export function GameSetup({ onStartGame }: GameSetupProps) {
  return (
    <div className="absolute inset-0 flex items-center justify-center bg-black/50 backdrop-blur-sm z-30 rounded-xl">
      <div
        className="text-center px-8 py-10 rounded-2xl"
        style={{
          background: "var(--bg-secondary)",
          border: "1px solid var(--border-subtle)",
          animation: "slide-up 400ms ease-out",
        }}
      >
        <p className="text-5xl mb-4">🏯</p>
        <h2 className="text-2xl font-bold text-[var(--text-primary)] mb-2">
          Xiangqi Clash
        </h2>
        <p className="text-sm text-[var(--text-secondary)] mb-6 max-w-xs">
          Watch two AI players battle in Chinese Chess.
          <br />
          All moves powered by LLM.
        </p>
        <button
          onClick={onStartGame}
          className="px-8 py-3 rounded-full text-white font-bold text-lg cursor-pointer transition-transform hover:scale-105 active:scale-95"
          style={{
            background:
              "linear-gradient(135deg, var(--player-red-primary), var(--player-black-primary))",
            boxShadow: "0 4px 24px rgba(239, 68, 68, 0.3)",
          }}
        >
          ⚔ Start Game
        </button>
      </div>
    </div>
  );
}
