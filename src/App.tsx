import { Suspense, useCallback, useEffect, useMemo, useRef, useState, lazy } from "react";
import { useXiangqiGame } from "./hooks/useXiangqiGame";
import { useWebSocket } from "./hooks/useWebSocket";
import { getMood } from "./hooks/useMoodState";
import { useDeliberation } from "./hooks/useDeliberation";
import { useArchetypeStats } from "./hooks/useArchetypeStats";
import { useMatchHistory } from "./hooks/useMatchHistory";
import { usePlayerProfile } from "./hooks/usePlayerProfile";
import { useBoardSize } from "./hooks/useBoardSize";
import { getArchetype } from "./archetypes";
import type { ArchetypeId } from "./archetypes";
import { getNextChallenge } from "./engine/next-challenge";
import { computeMilestones, MILESTONES } from "./engine/milestones";
import { extractMatchHighlights } from "./data/match-types";
import { XiangqiBoard } from "./components/XiangqiBoard";
import { Layout } from "./components/Layout";
import { Header } from "./components/Header";
import { StatusBar } from "./components/StatusBar";
import { GameOverlay } from "./components/GameOverlay";
import { MomentumAlert } from "./components/MomentumAlert";
import { MilestoneToast, useMilestoneToastQueue } from "./components/MilestoneToast";
import { PlayerCard } from "./components/PlayerCard";
import { AdvantageBar } from "./components/AdvantageBar";
import { Commentary, type CommentaryEntry } from "./components/Commentary";
import { MoveHistory } from "./components/MoveHistory";
import { useSoundEngine } from "./hooks/useSoundEngine";
import { useVoiceEngine } from "./hooks/useVoiceEngine";
import { useHapticEngine } from "./hooks/useHapticEngine";
import { useAccessibilityPrefs } from "./hooks/useAccessibilityPrefs";
import { useGameAnnouncer } from "./hooks/useGameAnnouncer";
import { useChessClock, TIME_PRESETS as CLOCK_PRESETS } from "./hooks/useChessClock";
import type { TimeControlConfig } from "./hooks/useChessClock";
import { loadDifficulty, getDifficultyInfo, type DifficultyLevel } from "./difficulty";
import { buildReplayData, type ReplayData, replayDataToGameReplay } from "./data/replay-types";
import { buildReplayUrl, encodeReplay, parseReplayFromHash } from "./data/replay-codec";
import { SharePrompt } from "./components/SharePrompt";
import { WatchPartyPanel } from "./components/WatchPartyPanel";
import { OpeningBadge } from "./components/OpeningBadge";
import { InstallPrompt } from "./components/InstallPrompt";
import { OfflineIndicator } from "./components/OfflineIndicator";
import { ScreenReaderAnnouncer } from "./components/ScreenReaderAnnouncer";
import { useHostRoom } from "./hooks/useHostRoom";
import { submitGameResult } from "./hooks/useLeaderboard";
import type { GameSubmission } from "./data/leaderboard-types";
import type { PlayerConfig, Side, SpeedSetting, WSServerMessage, GameMode } from "./types";

// Lazy-loaded page components (code-splitting — SC #1)
const ReplayViewer = lazy(() => import("./components/ReplayViewer").then(m => ({ default: m.ReplayViewer })));
const LeaderboardPage = lazy(() => import("./components/LeaderboardPage").then(m => ({ default: m.LeaderboardPage })));
const GalleryPage = lazy(() => import("./components/GalleryPage").then(m => ({ default: m.GalleryPage })));
const SpectatorView = lazy(() => import("./components/SpectatorView").then(m => ({ default: m.SpectatorView })));
const TournamentView = lazy(() => import("./components/TournamentView").then(m => ({ default: m.TournamentView })));
const MottoEditor = lazy(() => import("./components/MottoEditor").then(m => ({ default: m.MottoEditor })));
const StatsOverlay = lazy(() => import("./components/StatsOverlay").then(m => ({ default: m.StatsOverlay })));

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
  const [gameMode, setGameMode] = useState<GameMode>("watch");
  const [humanSide, setHumanSide] = useState<Side>("red");
  const [timeControl, setTimeControl] = useState<TimeControlConfig>(CLOCK_PRESETS.none);
  const [difficulty, setDifficulty] = useState<DifficultyLevel>(loadDifficulty);

  // === Replay state (Phase 11) ===
  const [replayMode, setReplayMode] = useState(false);
  const [replayData, setReplayData] = useState<ReplayData | null>(null);
  const [replayError, setReplayError] = useState(false);
  const lastReplayDataRef = useRef<ReplayData | null>(null);

  // === Leaderboard state (Phase 12) ===
  const [leaderboardMode, setLeaderboardMode] = useState(false);
  const [leaderboardToast, setLeaderboardToast] = useState<string | null>(null);

  // === Gallery state (Phase 13) ===
  const [galleryMode, setGalleryMode] = useState(false);
  const [mottoShared, setMottoShared] = useState(false);
  const [sharePromptDismissed, setSharePromptDismissed] = useState(false);
  const [galleryToast, setGalleryToast] = useState<string | null>(null);

  // === Watch Party state (Phase 14) ===
  const [spectatorMode, setSpectatorMode] = useState(false);
  const [spectatorRoomCode, setSpectatorRoomCode] = useState("");

  // === Tournament state (Phase 15) ===
  const [tournamentMode, setTournamentMode] = useState(false);

  const gameHandlerRef = useRef<((msg: WSServerMessage) => void) | null>(null);
  const lastUserSideRef = useRef<Side>("red");
  const lastUserArchetypeRef = useRef<ArchetypeId | undefined>(undefined);
  const gameStartTimeRef = useRef<number>(Date.now());

  // === Archetype stats ===
  const archetypeStats = useArchetypeStats();

  // === Sound engine ===
  const sound = useSoundEngine(replayMode ? "watch" : gameMode);

  // === Voice engine (Phase 17) ===
  const voice = useVoiceEngine();

  // === Haptic engine (Phase 18) ===
  const haptic = useHapticEngine();

  // === Accessibility preferences (Phase 19) — sets DOM attributes for CSS themes ===
  const a11yPrefs = useAccessibilityPrefs();

  // === Board size (Phase 18 — responsive) ===
  const { boardWidth, breakpoint } = useBoardSize();

  // === Match history + player profile ===
  const matchHistory = useMatchHistory();
  const playerProfile = usePlayerProfile(matchHistory.entries);
  const [showStats, setShowStats] = useState(false);
  const handleOpenStats = useCallback(() => setShowStats(true), []);
  const handleCloseStats = useCallback(() => setShowStats(false), []);

  // === Milestone toast system ===
  const toastQueue = useMilestoneToastQueue();
  const achievedMilestonesRef = useRef<Set<string>>(new Set());

  // === Voice first-enable toast (Phase 17 follow-up N1) ===
  const handleVoiceFirstEnable = useCallback(() => {
    toastQueue.enqueue({
      emoji: "🗣️",
      name: "Voice Narration",
      description: "AI commentators will now narrate the battle aloud.",
    });
  }, [toastQueue.enqueue]);

  // Initialize achieved set from existing match history
  useEffect(() => {
    const { achieved } = computeMilestones(matchHistory.entries);
    achievedMilestonesRef.current = new Set(achieved.map((m) => m.id));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- init only

  // === Hash-based routing (Phase 11-14) ===
  useEffect(() => {
    const hash = window.location.hash;
    if (hash === "#/leaderboard") {
      setLeaderboardMode(true);
    } else if (hash === "#/gallery") {
      setGalleryMode(true);
    } else if (hash.startsWith("#/watch/")) {
      const code = hash.slice("#/watch/".length);
      if (code) {
        setSpectatorMode(true);
        setSpectatorRoomCode(code);
      }
    } else if (hash.startsWith("#/replay/")) {
      const data = parseReplayFromHash(hash);
      if (data) {
        setReplayData(data);
        setReplayMode(true);
        setReplayError(false);
      } else {
        setReplayMode(true);
        setReplayError(true);
      }
    } else if (hash === "#/tournament") {
      setTournamentMode(true);
    }
  }, []);

  // === WebSocket ===
  const hostRoomHandlerRef = useRef<((msg: Record<string, unknown>) => boolean) | null>(null);
  const ws = useWebSocket({
    onMessage: useCallback((msg: WSServerMessage) => {
      // Let hostRoom handle room-related messages first
      if (hostRoomHandlerRef.current?.(msg as unknown as Record<string, unknown>)) return;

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
    onConnectionChange: useCallback((_connected: boolean) => {
      // WebSocket connection state tracked via ws.isConnected
    }, []),
  });

  // === Host Room (Phase 14 Watch Party) ===
  const hostRoom = useHostRoom({
    sendWs: ws.send as unknown as (msg: Record<string, unknown>) => void,
    isConnected: ws.isConnected,
  });
  // Wire the handler ref
  hostRoomHandlerRef.current = hostRoom.handleMessage;

  // === Game loop ===
  const game = useXiangqiGame({
    gameMode,
    humanSide: gameMode === "play" ? humanSide : undefined,
    onRequestMove: useCallback(
      (params: Parameters<typeof ws.requestMove>[0]) => {
        ws.requestMove(params);
      },
      [ws.requestMove],
    ),
  });

  gameHandlerRef.current = game.handleServerMessage;

  // === Chess clock ===
  const aiSide: Side = humanSide === "red" ? "black" : "red";
  const [clockSnapshot, clockActions] = useChessClock(
    timeControl,
    humanSide,
    game.currentTurn,
    useCallback(() => {
      // Timeout → forfeit: human loses
      game.forceGameOver?.({ winner: aiSide, reason: "timeout" });
    }, [game.forceGameOver, aiSide]),
  );

  // Start clock on first move
  const clockStartedRef = useRef(false);
  useEffect(() => {
    if (game.status === "playing" && game.moveCount === 1 && !clockStartedRef.current) {
      clockStartedRef.current = true;
      clockActions.start();
    }
  }, [game.status, game.moveCount, clockActions]);

  // Apply increment on each move
  const prevMoveCountClockRef = useRef(0);
  useEffect(() => {
    if (game.moveCount > prevMoveCountClockRef.current && clockStartedRef.current) {
      const lastMover = game.moveCount % 2 === 1 ? "red" : "black";
      clockActions.onMove(lastMover as Side);
    }
    prevMoveCountClockRef.current = game.moveCount;
  }, [game.moveCount, clockActions]);

  // Pause/resume clock with game
  useEffect(() => {
    if (game.isPaused && clockSnapshot.state === "running") {
      clockActions.pause();
    } else if (!game.isPaused && clockSnapshot.state === "paused") {
      clockActions.resume();
    }
  }, [game.isPaused, clockSnapshot.state, clockActions]);

  // Stop clock on game over
  useEffect(() => {
    if (game.status === "game_over" && clockSnapshot.state !== "stopped" && clockSnapshot.state !== "idle") {
      clockActions.stop();
    }
  }, [game.status, clockSnapshot.state, clockActions]);

  // PM #29: Pause human clock while stats overlay is open
  const statsWasPausedRef = useRef(false);
  useEffect(() => {
    if (showStats && clockSnapshot.state === "running") {
      clockActions.pause();
      statsWasPausedRef.current = true;
    } else if (!showStats && statsWasPausedRef.current) {
      statsWasPausedRef.current = false;
      if (clockSnapshot.state === "paused" && game.status === "playing" && !game.isPaused) {
        clockActions.resume();
      }
    }
  }, [showStats, clockSnapshot.state, clockActions, game.status, game.isPaused]);

  // === Screen reader game announcer (Phase 19) ===
  const gameAnnouncer = useGameAnnouncer(
    game.moveHistory,
    game.status,
    game.gameResult ?? null,
    game.moveCount,
  );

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

  // Deliberation display — instant text (no simulated typing per user directive)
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

  // === Voice narration — speak new commentary (Phase 17) ===
  const prevCommentaryCountRef = useRef(0);
  const prevOpeningRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    // Speak new (non-deliberation) commentary entries
    const nonDelib = commentaryEntries.filter((e) => !e.isDeliberation);
    if (nonDelib.length > prevCommentaryCountRef.current) {
      const latest = nonDelib[nonDelib.length - 1];
      if (latest && latest.text) {
        const archetypeId = players[latest.player]?.archetypeId as ArchetypeId | undefined;
        if (archetypeId) {
          const mood = latest.player === "red" ? redMood.name : blackMood.name;
          const sameArchetype = players.red?.archetypeId === players.black?.archetypeId;
          voice.speak(latest.text, archetypeId, {
            mood,
            sideOffset: sameArchetype ? latest.player : null,
            dramaticEvent: latest.text.toLowerCase().includes("checkmate") ? "checkmate"
              : latest.text.toLowerCase().includes("blunder") ? "blunder"
              : latest.text.toLowerCase().includes("brilliant") ? "brilliant"
              : undefined,
          });
        }
      }
    }
    prevCommentaryCountRef.current = nonDelib.length;
  }, [commentaryEntries, players, redMood.name, blackMood.name, voice]);

  // Speak opening announcement when detected
  useEffect(() => {
    const opening = game.recognizedOpening;
    if (opening && opening.entry.name !== prevOpeningRef.current) {
      prevOpeningRef.current = opening.entry.name;
      const archetypeId = players[game.currentTurn === "red" ? "red" : "black"]?.archetypeId as ArchetypeId | undefined;
      if (archetypeId && opening.entry.name) {
        const classification = (opening as { entry: { classification?: string } }).entry.classification ?? "positional";
        voice.speakOpening(
          opening.entry.name,
          classification as import("./data/opening-types").OpeningClassification,
          archetypeId,
        );
      }
    }
  }, [game.recognizedOpening, game.currentTurn, players, voice]);

  // === Sound effects — react to game events ===
  const prevMoveCountRef = useRef(0);
  const prevStatusRef = useRef(game.status);

  // Play sounds on new moves (move/capture, quality alerts, check)
  useEffect(() => {
    const mc = game.moveHistory.length;
    if (mc <= prevMoveCountRef.current) {
      prevMoveCountRef.current = mc;
      return;
    }
    prevMoveCountRef.current = mc;

    const lastMove = game.moveHistory[mc - 1];
    if (!lastMove) return;

    // 1. Base sound: capture REPLACES move (not additive)
    if (lastMove.isCapture) {
      sound.playSound("capture");
      haptic.vibrate("capture");
    } else {
      sound.playSound("move");
      haptic.vibrate("move");
    }

    // 2. Quality sound fires ALONGSIDE move/capture (concurrent)
    if (lastMove.quality === "brilliant") { sound.playSound("brilliant"); haptic.vibrate("brilliant"); }
    else if (lastMove.quality === "blunder") { sound.playSound("blunder"); haptic.vibrate("blunder"); }
    else if (lastMove.quality === "great") sound.playSound("great");

    // 3. Check fires AFTER move (but we schedule concurrently — browser handles timing)
    if (lastMove.isCheck) {
      sound.playSound("check");
      haptic.vibrate("check");
    }
  }, [game.moveHistory, sound, haptic]);

  // === Per-move milestone detection (Play mode only, not Watch) ===
  useEffect(() => {
    if (gameMode !== "play") return;
    const mc = game.moveHistory.length;
    if (mc === 0) return;
    const lastMove = game.moveHistory[mc - 1];
    if (!lastMove || lastMove.quality !== "brilliant") return;

    const perMoveMilestones = MILESTONES.filter((m) => m.toastTiming === "per-move");
    const currentBrilliants = game.moveHistory.filter((m) => m.quality === "brilliant").length;
    const lifetimeBrilliants = matchHistory.entries.reduce((sum, e) => {
      if (e.mode === "play" && e.highlights) return sum + e.highlights.brilliantMoves;
      return sum;
    }, 0) + currentBrilliants;

    for (const milestone of perMoveMilestones) {
      if (achievedMilestonesRef.current.has(milestone.id)) continue;
      let unlocked = false;
      if (milestone.id === "first-spark" && lifetimeBrilliants >= 1) unlocked = true;
      if (milestone.id === "diamond-mind" && lifetimeBrilliants >= 10) unlocked = true;
      if (unlocked) {
        achievedMilestonesRef.current.add(milestone.id);
        sound.playSound("milestone");
        toastQueue.enqueue({
          emoji: milestone.emoji,
          name: milestone.name,
          description: milestone.description,
          tier: milestone.tier,
        });
      }
    }
  }, [game.moveHistory, gameMode, matchHistory.entries, toastQueue.enqueue]);

  // Play game start sound when game begins
  useEffect(() => {
    if (game.status === "playing" && prevStatusRef.current !== "playing") {
      sound.playSound("gameStart");
      haptic.vibrate("gameStart");
    }
    // Play checkmate sound when game ends with checkmate, draw sound for draws, timeout buzzer for time forfeit
    if (game.status === "game_over" && prevStatusRef.current !== "game_over") {
      if (game.gameResult?.reason === "timeout") {
        sound.playSound("timeout");
      } else if (game.gameResult?.reason === "checkmate") {
        sound.playSound("checkmate");
        haptic.vibrate("checkmate");
      } else if (game.gameResult?.winner === "draw") {
        sound.playSound("draw");
      }
    }
    prevStatusRef.current = game.status;
  }, [game.status, game.gameResult, sound, haptic]);

  // === Tick sound: plays every second when human clock ≤ 10s ===
  const lastTickSecondRef = useRef<number>(-1);
  useEffect(() => {
    if (!clockSnapshot.isEnabled || game.status !== "playing") {
      lastTickSecondRef.current = -1;
      return;
    }
    const ms = clockSnapshot.humanTimeMs;
    if (ms <= 10000 && ms > 0) {
      const sec = Math.ceil(ms / 1000);
      if (sec !== lastTickSecondRef.current) {
        lastTickSecondRef.current = sec;
        sound.playSound("tick");
      }
    } else {
      lastTickSecondRef.current = -1;
    }
  }, [clockSnapshot.humanTimeMs, clockSnapshot.isEnabled, game.status, sound]);

  // === Config callbacks ===

  // Record archetype stats + match history on game over
  useEffect(() => {
    if (game.status === "game_over" && game.gameResult) {
      const redArch = players.red.archetypeId;
      const blackArch = players.black.archetypeId;
      if (redArch && blackArch) {
        archetypeStats.recordResult(redArch, blackArch, game.gameResult.winner);
        const humanPlayer = players.red.isHuman ? players.red : players.black.isHuman ? players.black : null;
        // Extract highlights from move history
        const hl = extractMatchHighlights(
          game.moveHistory,
          gameStartTimeRef.current,
          Date.now(),
          humanPlayer?.side,
        );
        // Record to match history (both Watch and Play modes — P0-B)
        matchHistory.recordMatch({
          mode: gameMode,
          redArchetype: redArch,
          blackArchetype: blackArch,
          humanSide: humanPlayer?.side,
          winner: game.gameResult.winner,
          moveCount: game.moveCount,
          duration: hl.duration,
          avgMoveQuality: hl.averageMoveQuality,
          highlights: {
            brilliantMoves: hl.brilliantMoves,
            blunders: hl.blunders,
            captureCount: hl.captureCount,
            opponentCaptureCount: hl.opponentCaptureCount,
            biggestSwing: hl.biggestSwing,
            longestCombo: hl.longestCombo,
            averageMoveQuality: hl.averageMoveQuality,
          },
          // Phase 9: time control data
          ...(clockSnapshot.isEnabled ? {
            timeControl: {
              preset: timeControl.initialTime === 180 && timeControl.increment === 2 ? "blitz"
                : timeControl.initialTime === 600 && timeControl.increment === 5 ? "rapid"
                : timeControl.initialTime === 1800 && timeControl.increment === 0 ? "classical"
                : "custom",
              initialMs: timeControl.initialTime * 1000,
              incrementMs: timeControl.increment * 1000,
            },
            humanTimeRemainingMs: clockSnapshot.humanTimeMs,
            isTimeout: game.gameResult.reason === "timeout",
          } : {}),
          // Phase 10: difficulty level
          difficulty,
          // Phase 11: replay data
          hasReplay: true,
          replayData: (() => {
            try {
              const rd = buildReplayData({
                redArchetype: redArch,
                blackArchetype: blackArch,
                winner: game.gameResult!.winner,
                reason: game.gameResult!.reason,
                moves: game.moveHistory.map((m) => ({
                  ucci: m.ucci,
                  evaluation: m.evaluation,
                  quality: m.quality,
                  evalDelta: m.evalDelta,
                  isCapture: m.isCapture,
                  isCheck: m.isCheck,
                  capturedPiece: m.capturedPiece,
                })),
                startTime: gameStartTimeRef.current,
                endTime: Date.now(),
                difficulty,
                ...(clockSnapshot.isEnabled ? {
                  timePreset: timeControl.initialTime === 180 && timeControl.increment === 2 ? "blitz"
                    : timeControl.initialTime === 600 && timeControl.increment === 5 ? "rapid"
                    : timeControl.initialTime === 1800 && timeControl.increment === 0 ? "classical"
                    : "custom",
                  timeInitial: timeControl.initialTime,
                  timeIncrement: timeControl.increment,
                } : {}),
                humanSide: humanPlayer?.side,
                humanTimeRemainingMs: clockSnapshot.isEnabled ? clockSnapshot.humanTimeMs : undefined,
              });
              lastReplayDataRef.current = rd;
              return encodeReplay(rd);
            } catch {
              return undefined;
            }
          })(),
        });

        // Per-game milestone toast detection (Play mode only)
        if (gameMode === "play") {
          const snapshot = [
            ...matchHistory.entries,
            {
              id: `temp-${Date.now()}`,
              timestamp: Date.now(),
              mode: gameMode as GameMode,
              redArchetype: redArch,
              blackArchetype: blackArch,
              humanSide: humanPlayer?.side,
              winner: game.gameResult.winner,
              moveCount: game.moveCount,
              duration: hl.duration,
              avgMoveQuality: hl.averageMoveQuality,
              highlights: {
                brilliantMoves: hl.brilliantMoves,
                blunders: hl.blunders,
                captureCount: hl.captureCount,
                opponentCaptureCount: hl.opponentCaptureCount,
                biggestSwing: hl.biggestSwing,
                longestCombo: hl.longestCombo,
                averageMoveQuality: hl.averageMoveQuality,
              },
            },
          ];
          const { achieved } = computeMilestones(snapshot);
          const newlyUnlocked = achieved.filter(
            (m) => !achievedMilestonesRef.current.has(m.id) && m.toastTiming !== "per-move",
          );
          for (const m of newlyUnlocked) {
            achievedMilestonesRef.current.add(m.id);
          }
          if (newlyUnlocked.length > 0) {
            sound.playSound("milestone");
            toastQueue.enqueueMany(
              newlyUnlocked.map((m) => ({
                emoji: m.emoji,
                name: m.name,
                description: m.description,
                tier: m.tier,
              })),
            );
          }
        }
      }
    }
  }, [game.status, game.gameResult, players, archetypeStats.recordResult, matchHistory.recordMatch, matchHistory.entries, gameMode, game.moveCount, game.moveHistory, toastQueue.enqueueMany]);

  // === Auto-submit to leaderboard (Phase 12) ===
  const leaderboardSubmittedRef = useRef<string | null>(null);
  useEffect(() => {
    if (game.status !== "game_over" || !game.gameResult) return;
    const redArch = players.red.archetypeId;
    const blackArch = players.black.archetypeId;
    if (!redArch || !blackArch) return;
    // Prevent double-submit for same game
    const gameKey = `${gameStartTimeRef.current}`;
    if (leaderboardSubmittedRef.current === gameKey) return;
    leaderboardSubmittedRef.current = gameKey;

    const humanPlayer = players.red.isHuman ? players.red : players.black.isHuman ? players.black : null;
    const durationS = Math.round((Date.now() - gameStartTimeRef.current) / 1000);
    const hl = extractMatchHighlights(game.moveHistory, gameStartTimeRef.current, Date.now(), humanPlayer?.side);

    const submission: GameSubmission = {
      id: `${gameStartTimeRef.current}-${Math.random().toString(36).slice(2, 8)}`,
      timestamp: gameStartTimeRef.current,
      mode: gameMode,
      redArchetype: redArch,
      blackArchetype: blackArch,
      winner: game.gameResult.winner,
      reason: game.gameResult.reason,
      moveCount: game.moveCount,
      durationS,
      difficulty,
      timePreset: clockSnapshot.isEnabled
        ? (timeControl.initialTime === 180 && timeControl.increment === 2 ? "blitz"
          : timeControl.initialTime === 600 && timeControl.increment === 5 ? "rapid"
          : timeControl.initialTime === 1800 && timeControl.increment === 0 ? "classical"
          : "custom")
        : "none",
      humanSide: humanPlayer?.side,
      brilliantCount: hl.brilliantMoves,
      blunderCount: hl.blunders,
      biggestSwing: hl.biggestSwing,
    };

    submitGameResult(submission, {
      onFirstSubmit: () => setLeaderboardToast("🏆 Game submitted to leaderboard!"),
    });
  }, [game.status, game.gameResult, players, gameMode, game.moveCount, game.moveHistory, difficulty, clockSnapshot.isEnabled, timeControl]);

  const handleGenerateRival = useCallback(
    (userMotto: string, userSide: Side) => {
      setRivalMottoStream("");
      setRivalReady(false);
      lastUserSideRef.current = userSide;
      ws.generateRival(userMotto, userSide);
    },
    [ws.generateRival],
  );

  const handleStartGame = useCallback(
    async (red: PlayerConfig, black: PlayerConfig, speed: SpeedSetting, tc?: TimeControlConfig, diff?: DifficultyLevel) => {
      setPlayers({ red, black });
      lastUserArchetypeRef.current = red.archetypeId ?? black.archetypeId;

      // Set difficulty (default to standard)
      setDifficulty(diff ?? "standard");

      // Set time control (default to none)
      const clockConfig = tc ?? CLOCK_PRESETS.none;
      setTimeControl(clockConfig);
      clockActions.reset(clockConfig);
      clockStartedRef.current = false;

      // Detect human play mode from PlayerConfig.isHuman
      const humanPlayer = red.isHuman ? red : black.isHuman ? black : null;
      if (humanPlayer) {
        setGameMode("play");
        setHumanSide(humanPlayer.side);
        ws.setGameConfig({
          gameMode: "human_vs_ai",
          humanSide: humanPlayer.side,
          humanArchetypeId: humanPlayer.archetypeId,
          difficulty: diff ?? "standard",
        });
      } else {
        setGameMode("watch");
        ws.setGameConfig({
          gameMode: "ai_vs_ai",
          difficulty: diff ?? "standard",
        });
      }

      await ws.setMottos(red.motto, black.motto, red.archetypeId, black.archetypeId);
      game.setSpeed(speed);
      gameStartTimeRef.current = Date.now();
      game.startGame();
    },
    [ws.setMottos, ws.setGameConfig, game.setSpeed, game.startGame, clockActions],
  );

  const handleQuickRematch = useCallback(async () => {
    setMottoShared(false);
    setSharePromptDismissed(false);
    // Re-send game config on rematch (server state per connection)
    const humanPlayer = players.red.isHuman ? players.red : players.black.isHuman ? players.black : null;
    if (humanPlayer) {
      ws.setGameConfig({
        gameMode: "human_vs_ai",
        humanSide: humanPlayer.side,
        humanArchetypeId: humanPlayer.archetypeId,
        difficulty,
      });
    } else {
      ws.setGameConfig({
        gameMode: "ai_vs_ai",
        difficulty,
      });
    }
    await ws.setMottos(players.red.motto, players.black.motto, players.red.archetypeId, players.black.archetypeId);
    gameStartTimeRef.current = Date.now();
    clockActions.reset();
    clockStartedRef.current = false;
    game.startGame();
  }, [ws.setMottos, ws.setGameConfig, players, game.startGame, clockActions]);

  const handleNewChampions = useCallback(() => {
    voice.cancel();
    setMottoShared(false);
    setSharePromptDismissed(false);
    setRivalMottoStream("");
    setRivalReady(false);
    setRivalName("");
    setGameMode("watch");
    clockActions.reset(CLOCK_PRESETS.none);
    clockStartedRef.current = false;
    game.resetGame();
  }, [game.resetGame, clockActions, voice]);

  // === Replay helpers (Phase 11) ===

  /** Build replayUrl from the current game's last recorded ReplayData */
  const currentReplayUrl = useMemo(() => {
    if (!lastReplayDataRef.current) return undefined;
    try { return buildReplayUrl(lastReplayDataRef.current); } catch { return undefined; }
  }, [game.status, lastReplayDataRef.current]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Get replay URL for a match history entry (for StatsOverlay share icons) */
  const getReplayUrl = useCallback((entry: import("./hooks/useMatchHistory").MatchEntry): string | null => {
    if (!entry.hasReplay || !entry.replayData) return null;
    try {
      return `${window.location.origin}${window.location.pathname}#/replay/${entry.replayData}`;
    } catch {
      return null;
    }
  }, []);

  /** Watch replay from a match history entry (StatsOverlay → ReplayViewer) */
  const handleWatchReplay = useCallback((entry: import("./hooks/useMatchHistory").MatchEntry) => {
    if (!entry.hasReplay || !entry.replayData) return;
    try {
      const data = parseReplayFromHash(`#/replay/${entry.replayData}`);
      if (data) {
        setReplayData(data);
        setReplayMode(true);
        setReplayError(false);
        setShowStats(false);
      }
    } catch {
      // Corrupted replay data — silently ignore
    }
  }, []);

  /** Exit replay mode */
  const handleReplayBack = useCallback(() => {
    setReplayMode(false);
    setReplayData(null);
    setReplayError(false);
    // Clear hash from URL
    if (window.location.hash.startsWith("#/replay/")) {
      history.replaceState(null, "", window.location.pathname);
    }
  }, []);

  // === Leaderboard helpers (Phase 12) ===

  /** Open leaderboard page */
  const handleOpenLeaderboard = useCallback(() => {
    setLeaderboardMode(true);
    history.pushState(null, "", "#/leaderboard");
  }, []);

  /** Exit leaderboard page */
  const handleLeaderboardBack = useCallback(() => {
    setLeaderboardMode(false);
    if (window.location.hash === "#/leaderboard") {
      history.replaceState(null, "", window.location.pathname);
    }
  }, []);

  /** Open gallery page (Phase 13) */
  const handleOpenGallery = useCallback(() => {
    setGalleryMode(true);
    history.pushState(null, "", "#/gallery");
  }, []);

  /** Exit gallery page */
  const handleGalleryBack = useCallback(() => {
    setGalleryMode(false);
    if (window.location.hash === "#/gallery") {
      history.replaceState(null, "", window.location.pathname);
    }
  }, []);

  /** Import motto from gallery — navigate to editor with pre-fill */
  const handleGalleryImport = useCallback((_motto: string, _archetypeId: ArchetypeId) => {
    setGalleryMode(false);
    if (window.location.hash === "#/gallery") {
      history.replaceState(null, "", window.location.pathname);
    }
    // Pre-fill handled by MottoEditor reading sessionStorage
  }, []);

  /** Exit spectator view (Phase 14) */
  const handleSpectatorBack = useCallback(() => {
    setSpectatorMode(false);
    setSpectatorRoomCode("");
    if (window.location.hash.startsWith("#/watch/")) {
      history.replaceState(null, "", window.location.pathname);
    }
  }, []);

  /** Join a watch party room as spectator (from landing page) */
  const handleJoinRoom = useCallback((roomCode: string) => {
    setSpectatorRoomCode(roomCode);
    setSpectatorMode(true);
    history.pushState(null, "", `#/watch/${roomCode}`);
  }, []);

  /** Exit tournament view (Phase 15) */
  const handleTournamentBack = useCallback(() => {
    setTournamentMode(false);
    if (window.location.hash === "#/tournament") {
      history.replaceState(null, "", window.location.pathname);
    }
  }, []);

  // Auto-dismiss leaderboard toast after 3s
  useEffect(() => {
    if (!leaderboardToast) return;
    const timer = setTimeout(() => setLeaderboardToast(null), 3000);
    return () => clearTimeout(timer);
  }, [leaderboardToast]);

  // Auto-dismiss gallery toast after 3s (SC #33)
  useEffect(() => {
    if (!galleryToast) return;
    const timer = setTimeout(() => setGalleryToast(null), 3000);
    return () => clearTimeout(timer);
  }, [galleryToast]);

  /** Share motto to gallery (from MottoEditor or SharePrompt) — triggers first-time toast */
  const handleShareMotto = useCallback(async (text: string, archetype: ArchetypeId): Promise<boolean> => {
    try {
      const CLIENT_ID_KEY = "xiangqi-clash-client-id";
      let clientId: string;
      try {
        clientId = localStorage.getItem(CLIENT_ID_KEY) ?? "";
        if (!clientId) {
          clientId = crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
          localStorage.setItem(CLIENT_ID_KEY, clientId);
        }
      } catch { clientId = `anon-${Date.now()}`; }

      const res = await fetch("/api/mottos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          text, archetype, clientId,
        }),
      });
      if (!res.ok) return false;

      // First-time gallery toast (SC #33)
      const toastKey = "xiangqi-clash-first-gallery-share";
      try {
        if (!localStorage.getItem(toastKey)) {
          localStorage.setItem(toastKey, "1");
          setGalleryToast("🎨 Your motto is now in the gallery!");
        }
      } catch { /* localStorage unavailable */ }
      return true;
    } catch {
      return false;
    }
  }, []);

  // === Next Challenge line for game-over ===
  const nextChallenge = useMemo(
    () => getNextChallenge(matchHistory.entries),
    [matchHistory.entries],
  );

  // === Match highlights for game-over bridge card ===
  const matchHighlightsForOverlay = useMemo(() => {
    if (game.status !== "game_over" || game.moveHistory.length === 0) return null;
    return extractMatchHighlights(
      game.moveHistory,
      gameStartTimeRef.current,
      Date.now(),
    );
  }, [game.status, game.moveHistory]);

  // === Spectator mode (Phase 14) ===
  if (spectatorMode && spectatorRoomCode) {
    return (
      <Suspense fallback={<div className="min-h-screen bg-[var(--bg-primary)] flex items-center justify-center text-[var(--text-tertiary)] text-sm">Loading…</div>}>
        <SpectatorView
          roomCode={spectatorRoomCode}
          onBack={handleSpectatorBack}
          playSound={sound.playSound}
          speakCommentary={(text, archetypeId) => voice.speak(text, archetypeId as import("./archetypes").ArchetypeId)}
        />
      </Suspense>
    );
  }

  // === Tournament mode (Phase 15) ===
  if (tournamentMode) {
    return (
      <Suspense fallback={<div className="min-h-screen bg-[var(--bg-primary)] flex items-center justify-center text-[var(--text-tertiary)] text-sm">Loading…</div>}>
        <TournamentView
          onBack={handleTournamentBack}
          playSound={sound.playSound}
          onArchetypeHover={(id) => id ? voice.speakPreview(id) : voice.cancel()}
        />
      </Suspense>
    );
  }

  // === Gallery mode (Phase 13) ===
  if (galleryMode) {
    return (
      <Suspense fallback={<div className="min-h-screen bg-[var(--bg-primary)] flex items-center justify-center text-[var(--text-tertiary)] text-sm">Loading…</div>}>
        <GalleryPage
          onBack={handleGalleryBack}
          onImportMotto={handleGalleryImport}
        />
      </Suspense>
    );
  }

  // === Leaderboard mode (Phase 12) ===
  if (leaderboardMode) {
    return (
      <Suspense fallback={<div className="min-h-screen bg-[var(--bg-primary)] flex items-center justify-center text-[var(--text-tertiary)] text-sm">Loading…</div>}>
        <LeaderboardPage
          onBack={handleLeaderboardBack}
          matchEntries={matchHistory.entries}
          onReplayClick={(gameId) => {
            const entry = matchHistory.entries.find((e) => e.id === gameId);
            if (entry) handleWatchReplay(entry);
          }}
          favoriteArchetype={playerProfile.favoriteArchetype}
        />
      </Suspense>
    );
  }

  // === Replay mode (Phase 11) ===
  if (replayMode) {
    const gameReplay = replayData ? replayDataToGameReplay(replayData) : null;
    return (
      <Suspense fallback={<div className="min-h-screen bg-[var(--bg-primary)] flex items-center justify-center text-[var(--text-tertiary)] text-sm">Loading…</div>}>
        <ReplayViewer
          replay={gameReplay}
          error={replayError}
          onBack={handleReplayBack}
          playSound={sound.playSound}
        />
      </Suspense>
    );
  }

  // === Motto config screen ===
  if (game.status === "landing") {
    return (
      <Suspense fallback={<div className="min-h-screen bg-[var(--bg-primary)] flex items-center justify-center text-[var(--text-tertiary)] text-sm">Loading…</div>}>
        <MottoEditor
          onStartGame={handleStartGame}
          acpAvailable={acpAvailable}
          onGenerateRival={handleGenerateRival}
          rivalMottoStream={rivalMottoStream}
          rivalReady={rivalReady}
          rivalName={rivalName}
          initialMotto={players[lastUserSideRef.current].motto || undefined}
          initialSide={lastUserSideRef.current}
          initialArchetype={lastUserArchetypeRef.current}
          getArchetypeRecord={archetypeStats.getRecord}
          initialMode={gameMode}
          onOpenStats={handleOpenStats}
          onOpenLeaderboard={handleOpenLeaderboard}
          onOpenGallery={handleOpenGallery}
          onShareMotto={handleShareMotto}
          onJoinRoom={handleJoinRoom}
          onArchetypeHover={(id) => id ? voice.speakPreview(id) : voice.cancel()}
        />
        <StatsOverlay
          isOpen={showStats}
          onClose={handleCloseStats}
          profile={playerProfile.profile}
          matchEntries={matchHistory.entries}
          getArchetypeRecord={archetypeStats.getRecord}
          favoriteArchetype={playerProfile.favoriteArchetype}
          favoriteRival={playerProfile.favoriteRival}
          totalGames={playerProfile.totalGames}
          archetypeStats={archetypeStats.stats}
          getReplayUrl={getReplayUrl}
          onWatchReplay={handleWatchReplay}
        />
        {/* First-time leaderboard toast (Phase 12) */}
        {leaderboardToast && (
          <div
            className="fixed bottom-6 left-1/2 -translate-x-1/2 px-4 py-2 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] shadow-lg z-50"
            data-testid="leaderboard-toast"
          >
            {leaderboardToast}
          </div>
        )}
        {/* First-time gallery toast (SC #33) */}
        {galleryToast && (
          <div
            className="fixed bottom-6 left-1/2 -translate-x-1/2 px-4 py-2 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] shadow-lg z-50"
            data-testid="gallery-toast"
          >
            {galleryToast}
          </div>
        )}
      </Suspense>
    );
  }

  // === Full 3-column layout for active game ===
  return (
    <>
    <OfflineIndicator />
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
          onOpenStats={handleOpenStats}
          isMuted={sound.isMuted}
          onToggleMute={sound.toggleMute}
          isVoiceEnabled={voice.isVoiceEnabled}
          isVoiceSpeaking={voice.isSpeaking}
          isVoiceAvailable={voice.availability === "available"}
          onToggleVoice={voice.toggleVoice}
          onVoiceFirstEnable={handleVoiceFirstEnable}
          isHighContrast={a11yPrefs.isHighContrast}
          onToggleHighContrast={a11yPrefs.toggleHighContrast}
          isColorBlind={a11yPrefs.isColorBlind}
          onToggleColorBlind={a11yPrefs.toggleColorBlind}
          difficultyBadge={difficulty !== "standard" ? getDifficultyInfo(difficulty).emoji + " " + getDifficultyInfo(difficulty).label : undefined}
          breakpoint={breakpoint}
        />
      }
      leftPanel={
        <>
          {/* Top card matches top of board. When flipped, Red is at top. */}
          {(() => {
            const isFlipped = gameMode === "play" && humanSide === "black";
            const topSide: Side = isFlipped ? "red" : "black";
            const bottomSide: Side = isFlipped ? "black" : "red";
            const topMood = topSide === "red" ? redMood : blackMood;
            const bottomMood = bottomSide === "red" ? redMood : blackMood;
            const topEval = topSide === "red" ? game.evaluation : -game.evaluation;
            const bottomEval = bottomSide === "red" ? game.evaluation : -game.evaluation;
            const humanMoveCountFor = (side: Side) =>
              players[side].isHuman
                ? game.moveHistory.filter(m => m.player === side).length
                : undefined;
            return (
              <>
                <PlayerCard
                  player={players[topSide]}
                  playerColor={topSide}
                  isActive={game.currentTurn === topSide}
                  isThinking={!!game.thinking && game.thinking.player === topSide}
                  thinkingPhase={game.thinking?.player === topSide ? game.thinking.phase : null}
                  thinkingTime={null}
                  mood={topMood.name}
                  capturedPieces={capturedPieces[topSide]}
                  materialAdvantage={topEval}
                  deliberation={
                    game.thinking?.player === topSide ? deliberation.displayText : ""
                  }
                  isDeliberationStreaming={
                    game.thinking?.player === topSide && deliberation.isStreaming
                  }
                  humanMoveCount={humanMoveCountFor(topSide)}
                  clockTimeMs={topSide === humanSide ? clockSnapshot.humanTimeMs : clockSnapshot.aiElapsedMs}
                  clockIsHuman={topSide === humanSide}
                  clockIsActive={game.currentTurn === topSide && clockSnapshot.state === "running"}
                  clockLastIncrement={topSide === humanSide ? clockSnapshot.lastIncrement : null}
                  clockIsEnabled={clockSnapshot.isEnabled}
                />
                <PlayerCard
                  player={players[bottomSide]}
                  playerColor={bottomSide}
                  isActive={game.currentTurn === bottomSide}
                  isThinking={!!game.thinking && game.thinking.player === bottomSide}
                  thinkingPhase={game.thinking?.player === bottomSide ? game.thinking.phase : null}
                  thinkingTime={null}
                  mood={bottomMood.name}
                  capturedPieces={capturedPieces[bottomSide]}
                  materialAdvantage={bottomEval}
                  deliberation={
                    game.thinking?.player === bottomSide ? deliberation.displayText : ""
                  }
                  isDeliberationStreaming={
                    game.thinking?.player === bottomSide && deliberation.isStreaming
                  }
                  humanMoveCount={humanMoveCountFor(bottomSide)}
                  clockTimeMs={bottomSide === humanSide ? clockSnapshot.humanTimeMs : clockSnapshot.aiElapsedMs}
                  clockIsHuman={bottomSide === humanSide}
                  clockIsActive={game.currentTurn === bottomSide && clockSnapshot.state === "running"}
                  clockLastIncrement={bottomSide === humanSide ? clockSnapshot.lastIncrement : null}
                  clockIsEnabled={clockSnapshot.isEnabled}
                />
              </>
            );
          })()}
        </>
      }
      center={
        <div className="relative flex items-stretch gap-2">
          {/* AdvantageBar — left of board */}
          <AdvantageBar
            evaluation={game.evaluation}
            isGameOver={game.status === "game_over"}
            winner={game.gameResult?.winner}
            lastEvalDelta={
              game.moveHistory.length >= 2
                ? (game.moveHistory[game.moveHistory.length - 1]?.evaluation ?? 0) -
                  (game.moveHistory[game.moveHistory.length - 2]?.evaluation ?? 0)
                : undefined
            }
          />
          <div id="main-board" className="relative">
          <XiangqiBoard
            fen={game.fen}
            lastMove={game.lastMove}
            width={boardWidth}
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
            redAuraColor={getArchetype(players.red.archetypeId).auraColor}
            blackAuraColor={getArchetype(players.black.archetypeId).auraColor}
            isInteractive={gameMode === "play" && game.awaitingHumanMove}
            humanSide={gameMode === "play" ? humanSide : undefined}
            legalMoves={gameMode === "play" ? game.currentLegalMoves : undefined}
            onHumanMove={gameMode === "play" ? game.submitHumanMove : undefined}
            flipped={gameMode === "play" && humanSide === "black"}
            momentumAlert={game.momentumAlert ? { type: game.momentumAlert.type, player: game.momentumAlert.player } : null}
          />
          {/* Momentum alert overlay — BRILLIANT!/BLUNDER! etc. */}
          <MomentumAlert
            alert={
              game.momentumAlert
                ? {
                    type: game.momentumAlert.type as "brilliant" | "great" | "mistake" | "blunder",
                    player: game.momentumAlert.player,
                    playerName: players[game.momentumAlert.player].name,
                  }
                : null
            }
          />
          {/* Opening badge — shows detected opening name below board */}
          <OpeningBadge
            opening={game.recognizedOpening}
            moveCount={game.moveCount}
            archetypeId={players[game.currentTurn === "red" ? "red" : "black"].archetypeId as ArchetypeId}
          />
          {/* Pause / Game Over overlay */}
          {(game.status === "paused" || game.status === "game_over") && (
            <GameOverlay
              status={game.status === "game_over" ? "game_over" : "paused"}
              result={game.gameResult}
              capturedPieces={capturedPieces}
              gameDuration={matchHighlightsForOverlay?.duration ?? null}
              moveCount={game.moveCount}
              onResumeGame={game.resumeGame}
              onNewGame={handleNewChampions}
              onQuickRematch={handleQuickRematch}
              winnerAuraColor={
                game.gameResult?.winner && game.gameResult.winner !== "draw"
                  ? getArchetype(players[game.gameResult.winner].archetypeId).auraColor
                  : undefined
              }
              players={{
                red: { name: players.red.name, isHuman: players.red.isHuman },
                black: { name: players.black.name, isHuman: players.black.isHuman },
              }}
              nextChallenge={nextChallenge}
              onOpenStats={handleOpenStats}
              matchHighlights={matchHighlightsForOverlay}
              clockHumanTimeMs={clockSnapshot.humanTimeMs}
              clockAiElapsedMs={clockSnapshot.aiElapsedMs}
              clockIsEnabled={clockSnapshot.isEnabled}
              difficulty={difficulty}
              replayUrl={currentReplayUrl}
              openingName={game.recognizedOpening?.entry.name}
            />
          )}
          {/* Share motto prompt (Phase 13) — shown at game-over when motto not yet shared */}
          {game.status === "game_over" && game.gameResult && !mottoShared && !sharePromptDismissed && (
            (() => {
              const userSide = players.red.isHuman ? "red" as const : players.black.isHuman ? "black" as const : undefined;
              const shareSide = userSide ?? "red";
              const motto = players[shareSide].motto;
              const archId = players[shareSide].archetypeId;
              if (!motto || !archId) return null;
              return (
                <SharePrompt
                  motto={motto}
                  archetypeId={archId}
                  winner={game.gameResult.winner}
                  userSide={userSide}
                  isPlayMode={gameMode === "play"}
                  onShared={() => {
                    setMottoShared(true);
                    // First-time gallery toast (SC #33)
                    const toastKey = "xiangqi-clash-first-gallery-share";
                    try {
                      if (!localStorage.getItem(toastKey)) {
                        localStorage.setItem(toastKey, "1");
                        setGalleryToast("🎨 Your motto is now in the gallery!");
                      }
                    } catch { /* localStorage unavailable */ }
                  }}
                  onDismiss={() => setSharePromptDismissed(true)}
                />
              );
            })()
          )}
          </div>
        </div>
      }
      rightPanel={
        <div className="flex flex-col h-full gap-3">
          <div
            className="flex-1 min-h-[200px] overflow-hidden rounded-lg"
            style={{ background: "var(--bg-secondary)" }}
          >
            <Commentary entries={commentaryEntries} isSpeaking={voice.isSpeaking} />
          </div>
          <div
            className="flex-shrink-0 max-h-[35%] overflow-hidden rounded-lg"
            style={{ background: "var(--bg-secondary)" }}
          >
            <MoveHistory moves={game.moveHistory} />
          </div>
          {/* Watch Party Panel (Phase 14) */}
          <div
            className="flex-shrink-0 overflow-hidden rounded-lg"
            style={{ background: "var(--bg-secondary)" }}
          >
            <WatchPartyPanel
              isActive={hostRoom.isActive}
              roomCode={hostRoom.roomCode}
              spectatorCount={hostRoom.spectatorCount}
              chatMessages={hostRoom.chatMessages}
              onCreateRoom={hostRoom.createRoom}
              onCloseRoom={hostRoom.closeRoom}
            />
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
      breakpoint={breakpoint}
    />
    <Suspense fallback={null}>
      <StatsOverlay
        isOpen={showStats}
        onClose={handleCloseStats}
        profile={playerProfile.profile}
        matchEntries={matchHistory.entries}
        getArchetypeRecord={archetypeStats.getRecord}
        favoriteArchetype={playerProfile.favoriteArchetype}
        favoriteRival={playerProfile.favoriteRival}
        totalGames={playerProfile.totalGames}
        archetypeStats={archetypeStats.stats}
        getReplayUrl={getReplayUrl}
        onWatchReplay={handleWatchReplay}
      />
    </Suspense>
    <MilestoneToast queue={toastQueue.queue} onDismiss={toastQueue.dismiss} />
    <InstallPrompt isPlaying={game.status === "playing" || game.status === "paused"} />
    <ScreenReaderAnnouncer message={gameAnnouncer.announcement} politeness="polite" />
    </>
  );
}

export default App;
