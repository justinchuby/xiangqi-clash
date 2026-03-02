import { useCallback, useRef } from "react";
import { useXiangqiGame } from "./hooks/useXiangqiGame";
import { useWebSocket } from "./hooks/useWebSocket";
import { XiangqiBoard } from "./components/XiangqiBoard";
import type { SpeedSetting, WSServerMessage } from "./types";

function App() {
  // Use a ref to break the circular dependency: ws → onMessage → game → ws
  const gameHandlerRef = useRef<((msg: WSServerMessage) => void) | null>(null);

  // WebSocket connection — sends messages to server, receives responses
  const ws = useWebSocket({
    onMessage: useCallback((msg: WSServerMessage) => {
      if (msg.type === "HELLO_ACK") {
        console.log(`Server mode: ${msg.acpAvailable ? "Full (LLM)" : "Engine-only"}`);
        return;
      }
      gameHandlerRef.current?.(msg);
    }, []),
    onConnectionChange: useCallback((connected: boolean) => {
      console.log(`WebSocket ${connected ? "connected" : "disconnected"}`);
    }, []),
  });

  // Game loop — orchestrates turns, applies moves, detects game over
  const game = useXiangqiGame({
    onRequestMove: useCallback(
      (params: Parameters<typeof ws.requestMove>[0]) => {
        ws.requestMove(params);
      },
      [ws.requestMove],
    ),
  });

  // Keep ref in sync
  gameHandlerRef.current = game.handleServerMessage;

  return (
    <div className="flex flex-col items-center min-h-screen py-8 gap-6">
      {/* Header */}
      <div className="text-center">
        <h1 className="text-4xl font-extrabold text-[var(--text-primary)]">
          🏯 Xiangqi Clash
        </h1>
        <p className="text-sm text-[var(--text-secondary)] mt-1">
          {ws.isConnected ? "⚡ Connected" : "⏳ Connecting..."}
        </p>
      </div>

      {/* Game Controls */}
      {game.status === "landing" && (
        <button
          onClick={game.startGame}
          className="px-8 py-3 rounded-lg text-lg font-bold transition-all hover:scale-105"
          style={{
            background: "linear-gradient(135deg, var(--xq-red-primary), var(--xq-red-glow))",
            color: "white",
            boxShadow: "0 4px 16px rgba(192, 57, 43, 0.4)",
          }}
        >
          ⚔️ Begin Battle
        </button>
      )}

      {game.status === "playing" && (
        <div className="flex items-center gap-4">
          {/* Turn indicator */}
          <div className="flex items-center gap-2 text-sm">
            <span
              className="w-3 h-3 rounded-full animate-pulse"
              style={{
                background: game.currentTurn === "red"
                  ? "var(--xq-red-primary)"
                  : "var(--xq-black-primary)",
              }}
            />
            <span className="text-[var(--text-primary)] font-medium">
              {game.currentTurn === "red" ? "Red" : "Black"}'s turn
            </span>
            {game.thinking && (
              <span className="text-[var(--text-secondary)]">
                (thinking...)
              </span>
            )}
          </div>

          {/* Pause/Resume */}
          <button
            onClick={game.isPaused ? game.resumeGame : game.pauseGame}
            className="px-4 py-1.5 rounded text-sm font-medium bg-[var(--surface-secondary)] text-[var(--text-primary)] hover:opacity-80"
          >
            {game.isPaused ? "▶ Resume" : "⏸ Pause"}
          </button>

          {/* Speed */}
          <div className="flex gap-1">
            {(["slow", "medium", "fast"] as SpeedSetting[]).map((s) => (
              <button
                key={s}
                onClick={() => game.setSpeed(s)}
                className="px-3 py-1 rounded text-xs font-medium transition-colors"
                style={{
                  background: game.speed === s ? "var(--xq-red-primary)" : "var(--surface-secondary)",
                  color: game.speed === s ? "white" : "var(--text-secondary)",
                }}
              >
                {s === "slow" ? "🐢" : s === "medium" ? "🐎" : "🚀"}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Board */}
      <XiangqiBoard
        fen={game.fen}
        lastMove={game.lastMove}
        width={450}
        isCheck={game.isCheck}
        isCheckmate={game.gameResult?.reason === "checkmate"}
        loser={
          game.gameResult?.reason === "checkmate" && game.gameResult.winner !== "draw"
            ? (game.gameResult.winner === "red" ? "black" : "red")
            : null
        }
      />

      {/* Deliberation text */}
      {game.thinking?.phase === "deliberation" && game.deliberation && (
        <div className="text-sm text-[var(--text-secondary)] italic max-w-md text-center">
          {game.deliberation}
        </div>
      )}

      {/* Move info */}
      {game.lastMove && (
        <div className="text-center text-sm">
          <span className="text-[var(--text-secondary)]">
            Move {game.moveCount}:{" "}
          </span>
          <span
            className="font-mono font-bold"
            style={{
              color: game.currentTurn === "red"
                ? "var(--xq-black-primary)"
                : "var(--xq-red-primary)",
            }}
          >
            {game.lastMove}
          </span>
          <span className="text-[var(--text-secondary)] ml-2">
            Eval: {game.evaluation > 0 ? "+" : ""}
            {(game.evaluation / 100).toFixed(1)}
          </span>
        </div>
      )}

      {/* Game Over */}
      {game.status === "game_over" && game.gameResult && (
        <div
          className="p-6 rounded-xl text-center max-w-md"
          style={{
            background: "var(--surface-secondary)",
            border: "2px solid var(--xq-board-border)",
          }}
        >
          <h2 className="text-2xl font-bold text-[var(--text-primary)] mb-2">
            {game.gameResult.winner === "draw"
              ? "🤝 Draw!"
              : game.gameResult.winner === "red"
                ? "🔴 Red Wins!"
                : "🟣 Black Wins!"}
          </h2>
          <p className="text-sm text-[var(--text-secondary)] mb-1">
            {game.gameResult.reason} · {game.moveCount} moves
          </p>
          <button
            onClick={game.resetGame}
            className="mt-4 px-6 py-2 rounded-lg font-medium text-white"
            style={{ background: "var(--xq-red-primary)" }}
          >
            Play Again
          </button>
        </div>
      )}
    </div>
  );
}

export default App;
