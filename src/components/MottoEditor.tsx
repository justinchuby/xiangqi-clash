/**
 * Motto configuration flow — 3 screens + Quick Start.
 *
 * Screen 1: Landing (Configure vs Quick Start)
 * Screen 2: Configure YOUR Champion (side picker + motto + presets)
 * Screen 3: Rival Reveal (fade-in reveal + regenerate/edit)
 * Then → Ready screen (fight card)
 */

import { useState, useCallback, useRef, useEffect } from "react";
import { MOTTO_PRESETS, MOTTO_MAX_LENGTH } from "./MottoPresets";
import { ArchetypePicker } from "./ArchetypePicker";
import { ChineseSeal } from "./ChineseSeal";
import { TimeControlSelector } from "./TimeControlSelector";
import { DifficultySelector } from "./DifficultySelector";
import { DEFAULT_ARCHETYPE, getArchetype, getRandomArchetype, getContrastingArchetype, type ArchetypeId } from "../archetypes";
import type { Side, PlayerConfig, SpeedSetting } from "../types";
import { TIME_PRESETS } from "../hooks/useChessClock";
import type { TimeControlConfig, TimePreset } from "../hooks/useChessClock";
import { loadDifficulty, saveDifficulty, type DifficultyLevel } from "../difficulty";
import type { ArchetypeWLD } from "../hooks/useArchetypeStats";

export type ConfigScreen = "landing" | "configure" | "rival-reveal" | "ready" | "human-setup";

export interface MottoEditorProps {
  onStartGame: (
    red: PlayerConfig,
    black: PlayerConfig,
    speed: SpeedSetting,
    timeControl?: TimeControlConfig,
    difficulty?: DifficultyLevel,
  ) => void;
  /** Whether ACP is available for rival generation */
  acpAvailable: boolean;
  /** Send a GENERATE_RIVAL WS message */
  onGenerateRival: (userMotto: string, userSide: Side) => void;
  /** Streamed rival motto (tokens arrive incrementally) */
  rivalMottoStream: string;
  /** Whether rival generation is complete */
  rivalReady: boolean;
  /** Suggested rival name from LLM */
  rivalName: string;
  /** Pre-fill user motto from previous game (New Champions flow) */
  initialMotto?: string;
  /** Pre-fill user side from previous game */
  initialSide?: Side;
  /** Pre-fill archetype from previous game */
  initialArchetype?: ArchetypeId;
  /** Get W/L/D stats for an archetype */
  getArchetypeRecord: (id: ArchetypeId) => ArchetypeWLD;
  /** Initial game mode (for returning from game) */
  initialMode?: import("../types").GameMode;
  /** Open the stats dashboard overlay */
  onOpenStats?: () => void;
  /** Open the leaderboard page (Phase 12) */
  onOpenLeaderboard?: () => void;
  /** Open the motto gallery (Phase 13) */
  onOpenGallery?: () => void;
  /** Open tournament mode (Phase 15) */
  onOpenTournament?: () => void;
  /** Share motto to gallery (Phase 14 deferral SC #31) */
  onShareMotto?: (text: string, archetype: ArchetypeId) => Promise<boolean>;
  /** Join a Watch Party room as spectator (Phase 14) */
  onJoinRoom?: (roomCode: string) => void;
  /** Called when hovering archetype card (for voice preview, Phase 17) */
  onArchetypeHover?: (id: ArchetypeId | null) => void;
}

const DEFAULT_MOTTO = "Play with honor and strategy";

const QUICK_START_RED: PlayerConfig = {
  name: "Red Champion",
  motto: "Strike first, ask questions never",
  side: "red",
  archetypeId: "tactician",
};

const QUICK_START_BLACK: PlayerConfig = {
  name: "Black Champion",
  motto: "Every position has a truth",
  side: "black",
  archetypeId: "philosopher",
};

export function MottoEditor({
  onStartGame,
  acpAvailable,
  onGenerateRival,
  rivalMottoStream,
  rivalReady,
  rivalName,
  initialMotto,
  initialSide,
  initialArchetype,
  getArchetypeRecord,
  initialMode,
  onOpenStats,
  onOpenLeaderboard,
  onOpenGallery,
  onOpenTournament,
  onShareMotto,
  onJoinRoom,
  onArchetypeHover,
}: MottoEditorProps) {
  const [screen, setScreen] = useState<ConfigScreen>(initialMotto ? "configure" : "landing");
  const [userSide, setUserSide] = useState<Side>(initialSide ?? "red");
  const [userMotto, setUserMotto] = useState(initialMotto ?? DEFAULT_MOTTO);
  const [userArchetype, setUserArchetype] = useState<ArchetypeId>(initialArchetype ?? DEFAULT_ARCHETYPE);
  const [rivalMotto, setRivalMotto] = useState("");
  const [rivalArchetypeId, setRivalArchetypeId] = useState<ArchetypeId | null>(null);
  const [isEditingRival, setIsEditingRival] = useState(false);
  const [speed, setSpeed] = useState<SpeedSetting>("medium");
  const [timePreset, setTimePreset] = useState<TimePreset>("none");
  const [timeConfig, setTimeConfig] = useState<TimeControlConfig>(TIME_PRESETS.none);
  const [difficulty, setDifficulty] = useState<DifficultyLevel>(loadDifficulty);
  const [regenerateCount, setRegenerateCount] = useState(0);
  const [isGenerating, setIsGenerating] = useState(false);
  const [playerName, setPlayerName] = useState("You");
  const [gameMode, setGameMode] = useState<"watch" | "play">(initialMode ?? "watch");
  const [importedFromGallery, setImportedFromGallery] = useState(false);
  const [shareStatus, setShareStatus] = useState<"idle" | "sharing" | "done" | "error">("idle");
  const [roomCodeInput, setRoomCodeInput] = useState("");
  const mottoInputRef = useRef<HTMLTextAreaElement>(null);

  const rivalSide: Side = userSide === "red" ? "black" : "red";

  // Read sessionStorage for gallery import (Phase 13)
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem("xiangqi-gallery-import");
      if (!raw) return;
      const data = JSON.parse(raw) as { motto: string; archetypeId: string };
      if (data.motto) setUserMotto(data.motto);
      if (data.archetypeId) setUserArchetype(data.archetypeId as ArchetypeId);
      setImportedFromGallery(true);
      setScreen("configure");
      sessionStorage.removeItem("xiangqi-gallery-import");
    } catch { /* ignore parse errors */ }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- mount only

  // Sync streamed rival motto
  useEffect(() => {
    if (rivalMottoStream && !isEditingRival) {
      setRivalMotto(rivalMottoStream);
    }
  }, [rivalMottoStream, isEditingRival]);

  useEffect(() => {
    if (rivalReady) {
      setIsGenerating(false);
    }
  }, [rivalReady]);

  const handleQuickStart = useCallback(() => {
    const redArch = getRandomArchetype();
    const blackArch = getContrastingArchetype(redArch);

    if (gameMode === "play") {
      // Quick Start in Play mode: random human config
      const sides: Side[] = ["red", "black"];
      const humanSide = sides[Math.floor(Math.random() * 2)];
      const humanArch = redArch;
      const aiArch = blackArch;
      const humanConfig: PlayerConfig = {
        name: playerName.trim() || "You",
        motto: "",
        side: humanSide,
        archetypeId: humanArch,
        isHuman: true,
      };
      const aiConfig: PlayerConfig = {
        name: getArchetype(aiArch).name,
        motto: getArchetype(aiArch).playStyle,
        side: humanSide === "red" ? "black" : "red",
        archetypeId: aiArch,
      };
      const red = humanSide === "red" ? humanConfig : aiConfig;
      const black = humanSide === "black" ? humanConfig : aiConfig;
      onStartGame(red, black, speed, timeConfig, difficulty);
    } else {
      // Quick Start in Watch mode: AI vs AI
      onStartGame(
        { ...QUICK_START_RED, archetypeId: redArch },
        { ...QUICK_START_BLACK, archetypeId: blackArch },
        speed,
        undefined,
        difficulty,
      );
    }
  }, [onStartGame, speed, gameMode, playerName, timeConfig, difficulty]);

  /** Start a human vs AI game */
  const handleStartHumanGame = useCallback(() => {
    const aiArchetype = rivalArchetypeId ?? getContrastingArchetype(userArchetype);
    const humanConfig: PlayerConfig = {
      name: playerName.trim() || "You",
      motto: "",
      side: userSide,
      archetypeId: userArchetype,
      isHuman: true,
    };
    const aiConfig: PlayerConfig = {
      name: getArchetype(aiArchetype).name,
      motto: getArchetype(aiArchetype).playStyle,      side: userSide === "red" ? "black" : "red",
      archetypeId: aiArchetype,
    };
    const red = userSide === "red" ? humanConfig : aiConfig;
    const black = userSide === "black" ? humanConfig : aiConfig;
    onStartGame(red, black, speed, timeConfig, difficulty);
  }, [playerName, userSide, userArchetype, rivalArchetypeId, speed, onStartGame, timeConfig, difficulty]);

  const handleSummonRival = useCallback(() => {
    if (!userMotto.trim()) return;
    setIsGenerating(true);
    setRivalMotto("");
    setIsEditingRival(false);
    setRegenerateCount((c) => c + 1);
    setRivalArchetypeId(getContrastingArchetype(userArchetype));
    onGenerateRival(userMotto.trim(), userSide);
    setScreen("rival-reveal");
  }, [userMotto, userSide, userArchetype, onGenerateRival]);

  const handleRegenerate = useCallback(() => {
    if (regenerateCount >= 3) return;
    setIsGenerating(true);
    setRivalMotto("");
    setIsEditingRival(false);
    onGenerateRival(userMotto.trim(), userSide);
    setRegenerateCount((c) => c + 1);
  }, [regenerateCount, userMotto, userSide, onGenerateRival]);

  const handleBeginBattle = useCallback(() => {
    const userConfig: PlayerConfig = {
      name: userSide === "red" ? "Red Champion" : "Black Champion",
      motto: userMotto.trim(),
      side: userSide,
      archetypeId: userArchetype,
    };
    const rivalConfig: PlayerConfig = {
      name:
        rivalName ||
        (rivalSide === "red" ? "Red Champion" : "Black Champion"),
      motto: rivalMotto.trim() || "Every position has a truth",
      side: rivalSide,
      archetypeId: rivalArchetypeId ?? getContrastingArchetype(userArchetype),
    };
    const red = userSide === "red" ? userConfig : rivalConfig;
    const black = userSide === "black" ? userConfig : rivalConfig;
    onStartGame(red, black, speed, undefined, difficulty);
  }, [
    userSide,
    userMotto,
    userArchetype,
    rivalMotto,
    rivalName,
    rivalSide,
    rivalArchetypeId,
    speed,
    onStartGame,
    difficulty,
  ]);

  const handlePresetClick = useCallback((text: string) => {
    setUserMotto(text);
    mottoInputRef.current?.focus();
  }, []);

  const charCountColor =
    userMotto.length > 75
      ? "text-red-400"
      : userMotto.length > 60
        ? "text-yellow-400"
        : "text-[var(--text-tertiary)]";

  // --- Screen 1: Landing ---
  if (screen === "landing") {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
        <div
          className="text-center"
          style={{ animation: "slide-up 400ms ease-out" }}
        >
          <h1 className="text-4xl font-bold mb-2 text-[var(--text-primary)]">
            ⚔ XIANGQI CLASH
          </h1>
          <p className="text-[var(--text-secondary)] mb-8">
            Two Minds. One Board.
          </p>

          {/* Mode cards */}
          <div className="flex gap-4 justify-center mb-6">
            <button
              onClick={() => {
                setGameMode("watch");
                setScreen("configure");
              }}
              className="w-52 rounded-xl p-4 text-left cursor-pointer transition-all duration-150 hover:-translate-y-0.5"
              style={{
                background: "var(--bg-secondary)",
                border: `${gameMode === "watch" ? "2px" : "1px"} solid ${gameMode === "watch" ? "var(--player-red-primary)" : "var(--border-subtle)"}`,
                borderRadius: 12,
              }}
            >
              <p className="text-lg font-semibold text-[var(--text-primary)] mb-1">⚔ Watch</p>
              <p className="text-sm text-[var(--text-secondary)]">AI vs AI</p>
              <p className="text-xs text-[var(--text-tertiary)] mt-1">
                Two archetypes clash — you spectate
              </p>
            </button>
            <button
              onClick={() => {
                setGameMode("play");
                setScreen("human-setup");
              }}
              className="w-52 rounded-xl p-4 text-left cursor-pointer transition-all duration-150 hover:-translate-y-0.5"
              style={{
                background: "var(--bg-secondary)",
                border: `${gameMode === "play" ? "2px" : "1px"} solid ${gameMode === "play" ? "var(--player-red-primary)" : "var(--border-subtle)"}`,
                borderRadius: 12,
              }}
            >
              <p className="text-lg font-semibold text-[var(--text-primary)] mb-1">🎮 Play</p>
              <p className="text-sm text-[var(--text-secondary)]">Human vs AI</p>
              <p className="text-xs text-[var(--text-tertiary)] mt-1">
                Challenge an AI archetype
              </p>
            </button>
          </div>

          <button
            onClick={handleQuickStart}
            className="text-sm text-[var(--text-secondary)] hover:underline cursor-pointer"
          >
            ⚡ Quick Start
          </button>

          {onOpenStats && (
            <button
              onClick={onOpenStats}
              className="text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline cursor-pointer ml-4"
            >
              📊 Battle Stats
            </button>
          )}

          {onOpenLeaderboard && (
            <button
              onClick={onOpenLeaderboard}
              className="text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline cursor-pointer ml-4"
              data-testid="leaderboard-link"
            >
              🏆 Leaderboard
            </button>
          )}

          {onOpenGallery && (
            <button
              onClick={onOpenGallery}
              className="text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline cursor-pointer ml-4"
              data-testid="gallery-link"
            >
              📜 Gallery
            </button>
          )}

          {onOpenTournament && (
            <button
              onClick={onOpenTournament}
              className="text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline cursor-pointer ml-4"
              data-testid="tournament-link"
            >
              🏆 Tournament
            </button>
          )}

          {/* Watch Party room join (Phase 14) */}
          {onJoinRoom && (
            <div className="mt-4 flex items-center justify-center gap-2" data-testid="room-join-input">
              <input
                type="text"
                value={roomCodeInput}
                onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8))}
                placeholder="Room code"
                className="w-24 px-2 py-1 text-xs font-mono rounded bg-[var(--bg-tertiary)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none text-center"
                maxLength={8}
                data-testid="room-code-input"
              />
              <button
                onClick={() => { if (roomCodeInput.length >= 4) onJoinRoom(roomCodeInput); }}
                disabled={roomCodeInput.length < 4}
                className="px-3 py-1 text-xs rounded bg-[var(--bg-tertiary)] border border-[var(--border-subtle)] text-[var(--text-secondary)] cursor-pointer hover:text-[var(--text-primary)] disabled:opacity-50 disabled:cursor-default"
                data-testid="room-join-btn"
              >
                👥 Join Room
              </button>
            </div>
          )}

          <div className="mt-6 flex justify-center gap-2">
            {(["slow", "medium", "fast"] as SpeedSetting[]).map((s) => (
              <button
                key={s}
                onClick={() => setSpeed(s)}
                className={`px-4 py-1.5 rounded text-sm capitalize cursor-pointer ${
                  speed === s
                    ? "bg-[var(--bg-tertiary)] text-[var(--text-primary)] border border-[var(--player-red-primary)]"
                    : "bg-[var(--bg-secondary)] text-[var(--text-secondary)] border border-[var(--border-subtle)]"
                }`}
              >
                {s}
              </button>
            ))}
          </div>

          {/* Difficulty — visible in both Watch and Play modes */}
          <div className="mt-4 max-w-xs mx-auto">
            <DifficultySelector
              value={difficulty}
              onChange={(level) => {
                setDifficulty(level);
                saveDifficulty(level);
              }}
            />
          </div>
        </div>
      </div>
    );
  }

  // --- Human Play Setup Screen ---
  if (screen === "human-setup") {
    const opponentArchetype = rivalArchetypeId ?? getContrastingArchetype(userArchetype);
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
        <div
          className="w-full max-w-[480px] rounded-2xl p-8"
          style={{
            background: "var(--bg-secondary)",
            border: "1px solid var(--border-subtle)",
            borderTop: `4px solid var(--player-${userSide}-primary)`,
            animation: "slide-up 300ms ease-out",
          }}
        >
          <h2 className="text-xl font-bold mb-4 text-[var(--text-primary)]">
            🎮 PLAY VS AI
          </h2>

          {/* Player name */}
          <p className="text-sm text-[var(--text-secondary)] mb-2">
            Your name:
          </p>
          <input
            type="text"
            value={playerName}
            onChange={(e) => setPlayerName(e.target.value.slice(0, 20))}
            maxLength={20}
            className="w-full p-2.5 rounded-lg mb-4 text-sm"
            style={{
              background: "var(--bg-tertiary)",
              border: "1px solid var(--border-subtle)",
              color: "var(--text-primary)",
              outline: "none",
            }}
          />

          {/* Side Selector */}
          <p className="text-sm text-[var(--text-secondary)] mb-2">
            Pick your side:
          </p>
          <div className="flex gap-0 mb-4 rounded-lg overflow-hidden border border-[var(--border-subtle)]">
            <button
              onClick={() => setUserSide("red")}
              className={`flex-1 py-2 text-sm font-medium cursor-pointer transition-colors ${
                userSide === "red"
                  ? "bg-[var(--player-red-primary)] text-white"
                  : "bg-[var(--bg-tertiary)] text-[var(--text-secondary)]"
              }`}
            >
              🔴 Red (first move)
            </button>
            <button
              onClick={() => setUserSide("black")}
              className={`flex-1 py-2 text-sm font-medium cursor-pointer transition-colors ${
                userSide === "black"
                  ? "bg-[var(--player-black-primary)] text-white"
                  : "bg-[var(--bg-tertiary)] text-[var(--text-secondary)]"
              }`}
            >
              🟣 Black
            </button>
          </div>

          {/* Your Style */}
          <p className="text-sm text-[var(--text-secondary)] mb-2">
            Choose your style:
          </p>
          <ArchetypePicker
            selected={userArchetype}
            onSelect={(id) => {
              setUserArchetype(id);
              setRivalArchetypeId(getContrastingArchetype(id));
            }}
            getRecord={getArchetypeRecord}
            onArchetypeHover={onArchetypeHover}
          />

          {/* Opponent */}
          <p className="text-sm text-[var(--text-secondary)] mb-2 mt-2">
            Your rival:
          </p>
          <ArchetypePicker
            selected={opponentArchetype}
            onSelect={setRivalArchetypeId}
            getRecord={getArchetypeRecord}
            onArchetypeHover={onArchetypeHover}
          />

          {/* Time Control */}
          <div className="mt-4">
            <TimeControlSelector
              value={timePreset}
              onChange={(preset, config) => {
                setTimePreset(preset);
                setTimeConfig(config);
              }}
            />
          </div>

          {/* Difficulty */}
          <div className="mt-4">
            <DifficultySelector
              value={difficulty}
              onChange={(level) => {
                setDifficulty(level);
                saveDifficulty(level);
              }}
            />
          </div>

          {/* Navigation */}
          <div className="flex items-center justify-between mt-6">
            <button
              onClick={() => setScreen("landing")}
              className="text-sm text-[var(--text-tertiary)] hover:text-[var(--text-secondary)] cursor-pointer"
            >
              ← Back
            </button>
            <button
              onClick={handleStartHumanGame}
              className="px-6 py-2.5 rounded-full text-white font-medium cursor-pointer"
              style={{
                background: `var(--player-${userSide}-primary)`,
              }}
            >
              ⚔ Begin Battle →
            </button>
          </div>
        </div>
      </div>
    );
  }

  // --- Screen 2: Configure YOUR Champion ---
  if (screen === "configure") {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
        <div
          className="w-full max-w-[480px] rounded-2xl p-8"
          style={{
            background: "var(--bg-secondary)",
            border: "1px solid var(--border-subtle)",
            borderTop: `4px solid var(--player-${userSide}-primary)`,
            animation: "slide-up 300ms ease-out",
          }}
        >
          <h2 className="text-xl font-bold mb-4 text-[var(--text-primary)]">
            YOUR CHAMPION
          </h2>

          {/* Side Selector */}
          <p className="text-sm text-[var(--text-secondary)] mb-2">
            Pick your side:
          </p>
          <div className="flex gap-0 mb-6 rounded-lg overflow-hidden border border-[var(--border-subtle)]">
            <button
              onClick={() => setUserSide("red")}
              className={`flex-1 py-2 text-sm font-medium cursor-pointer transition-colors ${
                userSide === "red"
                  ? "bg-[var(--player-red-primary)] text-white"
                  : "bg-[var(--bg-tertiary)] text-[var(--text-secondary)]"
              }`}
            >
              🔴 Red
            </button>
            <button
              onClick={() => setUserSide("black")}
              className={`flex-1 py-2 text-sm font-medium cursor-pointer transition-colors ${
                userSide === "black"
                  ? "bg-[var(--player-black-primary)] text-white"
                  : "bg-[var(--bg-tertiary)] text-[var(--text-secondary)]"
              }`}
            >
              🟣 Black
            </button>
          </div>

          {/* Archetype Picker */}
          <ArchetypePicker
            selected={userArchetype}
            onSelect={setUserArchetype}
            getRecord={getArchetypeRecord}
            onArchetypeHover={onArchetypeHover}
          />

          {/* Motto Input */}
          <p className="text-sm text-[var(--text-secondary)] mb-2">
            What is your champion's motto?
          </p>
          <div className="relative mb-1">
            <textarea
              ref={mottoInputRef}
              value={userMotto}
              onChange={(e) => {
                if (e.target.value.length <= MOTTO_MAX_LENGTH) {
                  setUserMotto(e.target.value);
                  if (importedFromGallery) setImportedFromGallery(false);
                }
              }}
              placeholder="Enter a motto to shape your AI's personality..."
              className="w-full h-[72px] p-3.5 rounded-xl text-lg resize-none"
              style={{
                background: "var(--bg-tertiary)",
                border: `2px solid ${userMotto ? `var(--player-${userSide}-primary)` : "var(--border-subtle)"}`,
                color: "var(--text-primary)",
                outline: "none",
              }}
            />
            <span className={`absolute bottom-2 right-3 text-xs ${charCountColor}`}>
              {userMotto.length}/{MOTTO_MAX_LENGTH}
            </span>
          </div>

          {/* Imported from gallery indicator (Phase 13) */}
          {importedFromGallery && (
            <p
              className="text-xs text-[var(--text-tertiary)] italic mb-2"
              data-testid="imported-indicator"
            >
              📜 Imported from gallery
            </p>
          )}

          {/* Share to Gallery inline button (SC #31) */}
          {onShareMotto && userMotto.trim().length >= 5 && shareStatus !== "done" && (
            <button
              onClick={async () => {
                setShareStatus("sharing");
                const ok = await onShareMotto(userMotto.trim(), userArchetype);
                setShareStatus(ok ? "done" : "error");
              }}
              disabled={shareStatus === "sharing"}
              className="text-xs text-[var(--text-tertiary)] hover:text-[var(--text-secondary)] cursor-pointer disabled:opacity-50 mb-2"
              data-testid="editor-share-btn"
            >
              {shareStatus === "sharing" ? "Sharing…" : shareStatus === "error" ? "❌ Retry share" : "📤 Share to Gallery"}
            </button>
          )}
          {shareStatus === "done" && (
            <p className="text-xs text-[#34D399] mb-2" data-testid="editor-share-done">
              ✅ Shared to gallery!
            </p>
          )}

          {/* Preset Pills */}
          <p className="text-sm text-[var(--text-secondary)] mb-2 mt-4">
            Or pick a famous motto:
          </p>
          <div className="grid grid-cols-2 gap-2 mb-6">
            {MOTTO_PRESETS.map((preset) => (
              <button
                key={preset.text}
                onClick={() => handlePresetClick(preset.text)}
                className={`text-left text-[13px] p-2.5 rounded-lg border cursor-pointer transition-colors ${
                  userMotto === preset.text
                    ? `border-[var(--player-${userSide}-primary)] text-[var(--text-primary)]`
                    : "border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--text-tertiary)]"
                }`}
                style={{
                  background:
                    userMotto === preset.text
                      ? `color-mix(in srgb, var(--player-${userSide}-primary) 10%, var(--bg-tertiary))`
                      : "var(--bg-tertiary)",
                }}
              >
                {preset.emoji} {preset.text}
              </button>
            ))}
          </div>

          {/* Navigation */}
          <div className="flex items-center justify-between">
            <button
              onClick={() => setScreen("landing")}
              className="text-sm text-[var(--text-tertiary)] hover:text-[var(--text-secondary)] cursor-pointer"
            >
              ← Back
            </button>
            {acpAvailable ? (
              <button
                onClick={handleSummonRival}
                disabled={!userMotto.trim()}
                className="px-6 py-2.5 rounded-full text-white font-medium cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                style={{
                  background: userMotto.trim()
                    ? `var(--player-${userSide}-primary)`
                    : undefined,
                }}
              >
                ⚔ Summon Your Rival →
              </button>
            ) : (
              <button
                onClick={() => {
                  if (!userMotto.trim()) return;
                  setRivalMotto("Every position has a truth");
                  setRivalArchetypeId(getContrastingArchetype(userArchetype));
                  setScreen("ready");
                }}
                disabled={!userMotto.trim()}
                className="px-6 py-2.5 rounded-full text-white font-medium cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                style={{
                  background: userMotto.trim()
                    ? `var(--player-${userSide}-primary)`
                    : undefined,
                }}
              >
                Ready →
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // --- Screen 3: Rival Reveal ---
  if (screen === "rival-reveal") {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
        <div
          className="w-full max-w-[480px] rounded-2xl p-8"
          style={{
            background: "var(--bg-secondary)",
            border: "1px solid var(--border-subtle)",
            borderTop: `4px solid var(--player-${rivalSide}-primary)`,
            animation: "slide-up 300ms ease-out",
          }}
        >
          <h2 className="text-xl font-bold mb-4 text-[var(--text-primary)]">
            YOUR RIVAL
          </h2>

          {/* Rival Avatar */}
          <div className="flex items-center gap-3 mb-4">
            <div
              className="w-14 h-14 rounded-2xl flex items-center justify-center text-2xl"
              style={{
                background: `var(--player-${rivalSide}-primary)`,
                boxShadow: `0 0 20px var(--player-${rivalSide}-glow)`,
                animation: "pulse-glow 2s ease-in-out infinite",
              }}
            >
              {rivalSide === "red" ? "🔴" : "🟣"}
            </div>
            <div>
              <p className="text-[var(--text-primary)] font-semibold">
                {rivalName || (rivalSide === "red" ? "Red Rival" : "Black Rival")}
              </p>
              <p className="text-xs text-[var(--text-tertiary)]">
                ✨ Auto-generated rival
              </p>
            </div>
          </div>

          {/* Rival Motto Display / Edit */}
          <div
            className="p-4 rounded-xl mb-4 min-h-[72px]"
            style={{
              background: "var(--bg-tertiary)",
              border: `2px solid var(--player-${rivalSide}-primary)`,
            }}
          >
            {isEditingRival ? (
              <textarea
                value={rivalMotto}
                onChange={(e) => {
                  if (e.target.value.length <= MOTTO_MAX_LENGTH) {
                    setRivalMotto(e.target.value);
                  }
                }}
                className="w-full bg-transparent text-lg italic resize-none outline-none"
                style={{ color: `var(--player-${rivalSide}-primary)` }}
                rows={2}
                autoFocus
              />
            ) : (
              <p
                className="text-lg italic"
                style={{ color: `var(--player-${rivalSide}-primary)` }}
              >
                {isGenerating && !rivalMotto ? (
                  <span className="text-[var(--text-tertiary)]">
                    Summoning your rival
                    <span style={{ animation: "thinking-dots 1.5s infinite" }}>...</span>
                  </span>
                ) : (
                  `"${rivalMotto}"`
                )}
              </p>
            )}
          </div>

          {/* Controls */}
          <div className="flex gap-3 mb-6">
            <button
              onClick={handleRegenerate}
              disabled={isGenerating || regenerateCount >= 3}
              className="text-sm px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              style={{ background: "var(--bg-tertiary)" }}
            >
              🔀 Generate New
              {regenerateCount >= 3 && (
                <span className="ml-1 text-xs text-[var(--text-tertiary)]">
                  (max reached)
                </span>
              )}
            </button>
            <button
              onClick={() => setIsEditingRival(!isEditingRival)}
              className="text-sm px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              style={{ background: "var(--bg-tertiary)" }}
            >
              ✏️ {isEditingRival ? "Done" : "Edit"}
            </button>
          </div>

          {/* Navigation */}
          <div className="flex items-center justify-between">
            <button
              onClick={() => setScreen("configure")}
              className="text-sm text-[var(--text-tertiary)] hover:text-[var(--text-secondary)] cursor-pointer"
            >
              ← Back
            </button>
            <button
              onClick={() => setScreen("ready")}
              disabled={isGenerating || !rivalMotto.trim()}
              className="px-6 py-2.5 rounded-full text-white font-medium cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              style={{
                background:
                  !isGenerating && rivalMotto.trim()
                    ? `var(--player-${rivalSide}-primary)`
                    : undefined,
              }}
            >
              Ready →
            </button>
          </div>
        </div>
      </div>
    );
  }

  // --- Screen 4: Ready / Fight Card ---
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
      <div className="text-center" style={{ animation: "slide-up 400ms ease-out" }}>
        <h1 className="text-3xl font-bold mb-6 text-[var(--text-primary)]">
          ⚔ XIANGQI CLASH
        </h1>

        <div className="flex items-center gap-6 mb-8">
          {/* Red Card */}
          <div
            className="w-48 rounded-2xl p-5 text-center"
            style={{
              background: "var(--bg-secondary)",
              border: "1px solid var(--border-subtle)",
              borderTop: "4px solid var(--player-red-primary)",
              animation: "slide-up 400ms ease-out",
            }}
          >
            <div className="flex justify-center mb-2">
              <ChineseSeal
                character={getArchetype(userSide === "red" ? userArchetype : rivalArchetypeId ?? undefined).seal}
                color={getArchetype(userSide === "red" ? userArchetype : rivalArchetypeId ?? undefined).auraColor}
                size={48}
              />
            </div>
            <p className="font-semibold text-[var(--text-primary)] mb-1">
              {userSide === "red" ? "Your Champion" : rivalName || "Rival"}
            </p>
            <p
              className="text-[10px] mb-1"
              style={{ color: getArchetype(userSide === "red" ? userArchetype : rivalArchetypeId ?? undefined).auraColor, opacity: 0.7 }}
            >
              {getArchetype(userSide === "red" ? userArchetype : rivalArchetypeId ?? undefined).title}
            </p>
            <p
              className="text-sm italic line-clamp-3"
              style={{ color: "var(--player-red-primary)" }}
            >
              "{userSide === "red" ? userMotto : rivalMotto}"
            </p>
          </div>

          {/* VS */}
          <div
            className="text-3xl font-black text-[var(--text-tertiary)]"
            style={{ animation: "pulse-glow 2s ease-in-out infinite" }}
          >
            VS
          </div>

          {/* Black Card */}
          <div
            className="w-48 rounded-2xl p-5 text-center"
            style={{
              background: "var(--bg-secondary)",
              border: "1px solid var(--border-subtle)",
              borderTop: "4px solid var(--player-black-primary)",
              animation: "slide-up 400ms ease-out 100ms both",
            }}
          >
            <div className="flex justify-center mb-2">
              <ChineseSeal
                character={getArchetype(userSide === "black" ? userArchetype : rivalArchetypeId ?? undefined).seal}
                color={getArchetype(userSide === "black" ? userArchetype : rivalArchetypeId ?? undefined).auraColor}
                size={48}
              />
            </div>
            <p className="font-semibold text-[var(--text-primary)] mb-1">
              {userSide === "black" ? "Your Champion" : rivalName || "Rival"}
            </p>
            <p
              className="text-[10px] mb-1"
              style={{ color: getArchetype(userSide === "black" ? userArchetype : rivalArchetypeId ?? undefined).auraColor, opacity: 0.7 }}
            >
              {getArchetype(userSide === "black" ? userArchetype : rivalArchetypeId ?? undefined).title}
            </p>
            <p
              className="text-sm italic line-clamp-3"
              style={{ color: "var(--player-black-primary)" }}
            >
              "{userSide === "black" ? userMotto : rivalMotto}"
            </p>
          </div>
        </div>

        <button
          onClick={handleBeginBattle}
          className="block mx-auto mb-4 px-8 py-3 rounded-full text-white font-semibold text-lg cursor-pointer"
          style={{
            background:
              "linear-gradient(135deg, var(--player-red-primary), var(--player-black-primary))",
            width: 240,
          }}
        >
          ▶ Begin Battle
        </button>

        <div className="flex justify-center gap-2 mb-4">
          {(["slow", "medium", "fast"] as SpeedSetting[]).map((s) => (
            <button
              key={s}
              onClick={() => setSpeed(s)}
              className={`px-4 py-1.5 rounded text-sm capitalize cursor-pointer ${
                speed === s
                  ? "bg-[var(--bg-tertiary)] text-[var(--text-primary)] border border-[var(--player-red-primary)]"
                  : "bg-[var(--bg-secondary)] text-[var(--text-secondary)] border border-[var(--border-subtle)]"
              }`}
            >
              {s}
            </button>
          ))}
        </div>

        <button
          onClick={() => setScreen("configure")}
          className="text-sm text-[var(--text-tertiary)] hover:text-[var(--text-secondary)] cursor-pointer"
        >
          ← Edit Champions
        </button>
      </div>
    </div>
  );
}
