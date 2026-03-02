import { useCallback, useMemo, useRef, useState } from "react";
import { useXiangqiGame } from "./hooks/useXiangqiGame";
import { useWebSocket } from "./hooks/useWebSocket";
import { XiangqiBoard } from "./components/XiangqiBoard";
import { MottoEditor } from "./components/MottoEditor";
import { GameOverlay } from "./components/GameOverlay";
import { PlayerCard } from "./components/PlayerCard";
import type { PlayerConfig, Side, SpeedSetting, WSServerMessage } from "./types";

const DEFAULT_PLAYERS: { red: PlayerConfig; black: PlayerConfig } = {
  red: { name: "Red Champion", motto: "", side: "red" },
  black: { name: "Black Champion", motto: "", side: "black" },
};

function App() {
  // === Config state ===
  const [acpAvailable, setAcpAvailable] = useState(false);
  const [rivalMottoStream, setRivalMottoStream] = useState("");
  const [rivalReady, setRivalReady] = useState(false);
  const [rivalName, setRivalName] = useState("");
  const [players, setPlayers] = useState(DEFAULT_PLAYERS);

  const gameHandlerRef = useRef<((msg: WSServerMessage) => void) | null>(null);

  // === WebSocket ===
  const ws = useWebSocket({
    onMessage: useCallback((msg: WSServerMessage) => {
      switch (msg.type) {
        case "HELLO_ACK":
          setAcpAvailable(msg.acpAvailable);
          return;
        case "RIVAL_MOTTO_TOKEN":
          setRivalMottoStream((prev) => prev + msg.token);
          return;
        case "RIVAL_MOTTO_COMPLETE":
          setRivalMottoStream(msg.rivalMotto);
          setRivalName(msg.rivalName);
          setRivalReady(true);
          return;
        default:
          gameHandlerRef.current?.(msg);
      }
    }, []),
    onConnectionChange: useCallback((connected: boolean) => {
      console.log(`WebSocket ${connected ? "connected" : "disconnected"}`);
    }, []),
  });

  // === Game loop ===
  const game = useXiangqiGame({
    onRequestMove: useCallback(
      (params: Parameters<typeof ws.requestMove>[0]) => {
        ws.requestMove(params);
      },
      [ws.requestMove],
    ),
  });

  gameHandlerRef.current = game.handleServerMessage;

  // === Derived state ===
  const capturedPieces = useMemo(() => {
    const red: string[] = [];
    const black: string[] = [];
    for (const move of game.moveHistory) {
      if (move.capturedPiece) {
        if (move.player === "red") red.push(move.capturedPiece);
        else black.push(move.capturedPiece);
      }
    }
    return { red, black };
  }, [game.moveHistory]);

  // === Config callbacks ===
  const handleGenerateRival = useCallback(
    (userMotto: string, userSide: Side) => {
      setRivalMottoStream("");
      setRivalReady(false);
      ws.generateRival(userMotto, userSide);
    },
    [ws.generateRival],
  );

  const handleStartGame = useCallback(
    (red: PlayerConfig, black: PlayerConfig, speed: SpeedSetting) => {
      setPlayers({ red, black });
      ws.setMottos(red.motto, black.motto);
      game.setSpeed(speed);
      game.startGame();
    },
    [ws.setMottos, game.setSpeed, game.startGame],
  );

  const handleQuickRematch = useCallback(() => {
    ws.setMottos(players.red.motto, players.black.motto);
    game.startGame();
  }, [ws.setMottos, players, game.startGame]);

  const handleNewChampions = useCallback(() => {
    setRivalMottoStream("");
    setRivalReady(false);
    setRivalName("");
    game.resetGame();
  }, [game.resetGame]);

  const isGameActive =
    game.status === "playing" ||
    game.status === "paused" ||
    game.status === "game_over";

  return (
    <div className="flex flex-col items-center min-h-screen py-6 gap-4">
      {/* Header */}
      <div className="text-center">
        <h1 className="text-4xl font-extrabold text-[var(--text-primary)]">
          🏯 Xiangqi Clash
        </h1>
        <p className="text-sm text-[var(--text-secondary)] mt-1">
          {ws.isConnected ? "⚡ Connected" : "⏳ Connecting..."}
        </p>
      </div>

      {/* Player Cards — shown during active game */}
      {isGameActive && (
        <div className="flex items-start gap-4 w-full max-w-2xl px-4">
          <div className="flex-1 min-w-0">
            <PlayerCard
              player={players.red}
              playerColor="red"
              isActive={game.currentTurn === "red"}
              isThinking={!!game.thinking && game.thinking.player === "red"}
              thinkingPhase={
                game.thinking?.player === "red"
                  ? game.thinking.phase
                  : null
              }
              thinkingTime={null}
              mood="focused"
              capturedPieces={capturedPieces.red}
              materialAdvantage={
                game.evaluation > 0
                  ? Math.round(game.evaluation / 10)
                  : 0
              }
              deliberation={
                game.thinking?.player === "red" ? game.deliberation : ""
              }
              isDeliberationStreaming={
                !!game.thinking &&
                game.thinking.player === "red" &&
                game.thinking.phase === "deliberation"
              }
            />
          </div>
          <div className="flex-1 min-w-0">
            <PlayerCard
              player={players.black}
              playerColor="black"
              isActive={game.currentTurn === "black"}
              isThinking={!!game.thinking && game.thinking.player === "black"}
              thinkingPhase={
                game.thinking?.player === "black"
                  ? game.thinking.phase
                  : null
              }
              thinkingTime={null}
              mood="focused"
              capturedPieces={capturedPieces.black}
              materialAdvantage={
                game.evaluation < 0
                  ? Math.round(Math.abs(game.evaluation) / 10)
                  : 0
              }
              deliberation={
                game.thinking?.player === "black" ? game.deliberation : ""
              }
              isDeliberationStreaming={
                !!game.thinking &&
                game.thinking.player === "black" &&
                game.thinking.phase === "deliberation"
              }
            />
          </div>
        </div>
      )}

      {/* Game Controls */}
      {game.status === "playing" && (
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 text-sm">
            <span
              className="w-3 h-3 rounded-full animate-pulse"
              style={{
                background:
                  game.currentTurn === "red"
                    ? "var(--player-red-primary)"
                    : "var(--player-black-primary)",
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

          <button
            onClick={game.isPaused ? game.resumeGame : game.pauseGame}
            className="px-4 py-1.5 rounded text-sm font-medium bg-[var(--bg-tertiary)] text-[var(--text-primary)] hover:opacity-80"
          >
            {game.isPaused ? "▶ Resume" : "⏸ Pause"}
          </button>

          <div className="flex gap-1">
            {(["slow", "medium", "fast"] as SpeedSetting[]).map((s) => (
              <button
                key={s}
                onClick={() => game.setSpeed(s)}
                className="px-3 py-1 rounded text-xs font-medium transition-colors"
                style={{
                  background:
                    game.speed === s
                      ? "var(--player-red-primary)"
                      : "var(--bg-tertiary)",
                  color:
                    game.speed === s ? "white" : "var(--text-secondary)",
                }}
              >
                {s === "slow" ? "🐢" : s === "medium" ? "🐎" : "🚀"}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Board + Overlays */}
      <div className="relative">
        <XiangqiBoard
          fen={game.fen}
          lastMove={game.lastMove}
          width={450}
          isCheck={game.isCheck}
          isCheckmate={game.gameResult?.reason === "checkmate"}
          loser={
            game.gameResult?.reason === "checkmate" &&
            game.gameResult.winner !== "draw"
              ? game.gameResult.winner === "red"
                ? "black"
                : "red"
              : null
          }
        />

        {/* Pause / Game Over overlay */}
        {(game.status === "paused" || game.status === "game_over") && (
          <GameOverlay
            status={game.status === "game_over" ? "game_over" : "paused"}
            result={game.gameResult}
            capturedPieces={capturedPieces}
            gameDuration={null}
            moveCount={game.moveCount}
            onResumeGame={game.resumeGame}
            onNewGame={handleNewChampions}
            onQuickRematch={handleQuickRematch}
          />
        )}
      </div>

      {/* Move info */}
      {game.lastMove && isGameActive && (
        <div className="text-center text-sm">
          <span className="text-[var(--text-secondary)]">
            Move {game.moveCount}:{" "}
          </span>
          <span
            className="font-mono font-bold"
            style={{
              color:
                game.currentTurn === "red"
                  ? "var(--player-black-primary)"
                  : "var(--player-red-primary)",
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

      {/* Motto Config Screen — full-screen overlay when in landing state */}
      {game.status === "landing" && (
        <MottoEditor
          onStartGame={handleStartGame}
          acpAvailable={acpAvailable}
          onGenerateRival={handleGenerateRival}
          rivalMottoStream={rivalMottoStream}
          rivalReady={rivalReady}
          rivalName={rivalName}
        />
      )}
    </div>
  );
}

export default App;
