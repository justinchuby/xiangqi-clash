import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useXiangqiGame } from "./hooks/useXiangqiGame";
import { useWebSocket } from "./hooks/useWebSocket";
import { getMood } from "./hooks/useMoodState";
import { useDeliberation } from "./hooks/useDeliberation";
import { XiangqiBoard } from "./components/XiangqiBoard";
import { Layout } from "./components/Layout";
import { Header } from "./components/Header";
import { StatusBar } from "./components/StatusBar";
import { MottoEditor } from "./components/MottoEditor";
import { GameOverlay } from "./components/GameOverlay";
import { PlayerCard } from "./components/PlayerCard";
import { Commentary, type CommentaryEntry } from "./components/Commentary";
import { MoveHistory } from "./components/MoveHistory";
import { MomentumAlert, type MomentumAlertData } from "./components/MomentumAlert";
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
  const [momentumAlert, setMomentumAlert] = useState<MomentumAlertData | null>(null);
  const alertTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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

  // Latest confidence per player
  const latestConfidence = useMemo(() => {
    let red = 0.5;
    let black = 0.5;
    for (const move of game.moveHistory) {
      if (move.confidence !== null) {
        if (move.player === "red") red = move.confidence;
        else black = move.confidence;
      }
    }
    return { red, black };
  }, [game.moveHistory]);

  // Mood computation — confidence + material from each player's perspective
  const redMood = getMood(latestConfidence.red, game.evaluation);
  const blackMood = getMood(latestConfidence.black, -game.evaluation);

  // Deliberation typing animation — word-by-word with mood-based speed
  const activeMood = game.currentTurn === "red" ? redMood : blackMood;
  const deliberation = useDeliberation(activeMood.name);

  // Feed deliberation text when it arrives from server
  const prevDelibRef = useRef("");
  useEffect(() => {
    if (game.deliberation && game.deliberation !== prevDelibRef.current) {
      prevDelibRef.current = game.deliberation;
      deliberation.feedText(game.deliberation);
    }
    if (!game.deliberation && prevDelibRef.current) {
      prevDelibRef.current = "";
      deliberation.reset();
    }
  }, [game.deliberation, deliberation]);

  // Flush typing on decision phase; reset when thinking ends
  useEffect(() => {
    if (
      game.thinking?.phase === "decision_glow" ||
      game.thinking?.phase === "sacred_beat"
    ) {
      deliberation.flush();
    }
    if (!game.thinking) {
      deliberation.reset();
    }
  }, [game.thinking?.phase, deliberation]);

  // Commentary entries from move history
  const commentaryEntries = useMemo<CommentaryEntry[]>(() => {
    const entries: CommentaryEntry[] = [];
    let id = 0;
    for (const move of game.moveHistory) {
      if (move.reasoning) {
        entries.push({
          id: id++,
          text: move.reasoning,
          player: move.player,
          moveNumber: move.moveNumber,
          isDeliberation: true,
          timestamp: Date.now(),
        });
      }
      if (move.commentary) {
        entries.push({
          id: id++,
          text: move.commentary,
          player: move.player,
          moveNumber: move.moveNumber,
          timestamp: Date.now(),
        });
      }
    }
    return entries;
  }, [game.moveHistory]);

  // MomentumAlert — detect material swings (≥45cp GREAT/BLUNDER, ≥90cp BRILLIANT/MISTAKE)
  const prevMoveCountRef = useRef(0);
  useEffect(() => {
    if (game.moveCount <= prevMoveCountRef.current) {
      prevMoveCountRef.current = game.moveCount;
      return;
    }
    prevMoveCountRef.current = game.moveCount;

    const history = game.evalHistory;
    if (history.length < 2) return;
    const delta = history[history.length - 1] - history[history.length - 2];
    const absDelta = Math.abs(delta);
    if (absDelta < 45) return;

    const lastMove = game.moveHistory[game.moveHistory.length - 1];
    if (!lastMove) return;

    // Positive delta = Red gained, negative = Black gained
    const beneficiary = delta > 0 ? "red" : "black";
    let alertType: MomentumAlertData["type"];
    if (absDelta >= 90) {
      alertType = lastMove.player === beneficiary ? "brilliant" : "mistake";
    } else {
      alertType = lastMove.player === beneficiary ? "great" : "blunder";
    }

    setMomentumAlert({
      type: alertType,
      player: lastMove.player,
      playerName: lastMove.player === "red" ? "Red" : "Black",
    });

    if (alertTimeoutRef.current) clearTimeout(alertTimeoutRef.current);
    alertTimeoutRef.current = setTimeout(() => setMomentumAlert(null), 2000);
  }, [game.moveCount, game.evalHistory, game.moveHistory]);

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

  // === Motto config screen ===
  if (game.status === "landing") {
    return (
      <MottoEditor
        onStartGame={handleStartGame}
        acpAvailable={acpAvailable}
        onGenerateRival={handleGenerateRival}
        rivalMottoStream={rivalMottoStream}
        rivalReady={rivalReady}
        rivalName={rivalName}
        initialMotto={players.red.motto || undefined}
      />
    );
  }

  // === Full 3-column layout for active game ===
  return (
    <Layout
      header={
        <Header
          isPlaying={game.status === "playing" || game.status === "paused"}
          isPaused={game.isPaused}
          speed={game.speed}
          onSetSpeed={game.setSpeed}
          onTogglePause={game.isPaused ? game.resumeGame : game.pauseGame}
          onReset={handleNewChampions}
          acpAvailable={acpAvailable}
        />
      }
      leftPanel={
        <>
          {/* Black on top — matches board orientation (Black at top, Red at bottom) */}
          <PlayerCard
            player={players.black}
            playerColor="black"
            isActive={game.currentTurn === "black"}
            isThinking={!!game.thinking && game.thinking.player === "black"}
            thinkingPhase={game.thinking?.player === "black" ? game.thinking.phase : null}
            thinkingTime={null}
            mood={blackMood.name}
            capturedPieces={capturedPieces.black}
            materialAdvantage={-game.evaluation}
            deliberation={
              game.thinking?.player === "black" ? deliberation.displayText : ""
            }
            isDeliberationStreaming={
              game.thinking?.player === "black" && deliberation.isStreaming
            }
          />
          <PlayerCard
            player={players.red}
            playerColor="red"
            isActive={game.currentTurn === "red"}
            isThinking={!!game.thinking && game.thinking.player === "red"}
            thinkingPhase={game.thinking?.player === "red" ? game.thinking.phase : null}
            thinkingTime={null}
            mood={redMood.name}
            capturedPieces={capturedPieces.red}
            materialAdvantage={game.evaluation}
            deliberation={
              game.thinking?.player === "red" ? deliberation.displayText : ""
            }
            isDeliberationStreaming={
              game.thinking?.player === "red" && deliberation.isStreaming
            }
          />
        </>
      }
      center={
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
          <MomentumAlert alert={momentumAlert} />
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
      }
      rightPanel={
        <div className="flex flex-col h-full gap-3">
          <div
            className="flex-1 min-h-0 overflow-hidden rounded-lg"
            style={{ background: "var(--bg-secondary)" }}
          >
            <Commentary entries={commentaryEntries} />
          </div>
          <div
            className="flex-shrink-0 max-h-[40%] overflow-hidden rounded-lg"
            style={{ background: "var(--bg-secondary)" }}
          >
            <MoveHistory moves={game.moveHistory} />
          </div>
        </div>
      }
      statusBar={
        <StatusBar
          status={game.status}
          moveCount={game.moveCount}
          currentTurn={game.currentTurn}
          acpAvailable={acpAvailable}
          isCheck={game.isCheck}
          thinking={game.thinking}
          gameResult={game.gameResult}
        />
      }
    />
  );
}

export default App;
