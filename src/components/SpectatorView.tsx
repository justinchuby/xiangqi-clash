/**
 * SpectatorView — main layout for watch party spectators.
 *
 * 4-column layout: board + sidebar + move list + chat panel (260px).
 * Read-only board, no interaction.
 * Includes: RoomBar, ChatPanel, PredictionPanel, EmojiReactions,
 * JoinContextBanner, AdvantageBar, move history.
 */

import { useState, useCallback, useRef, useEffect, useMemo } from "react";
import { useWatchParty } from "../hooks/useWatchParty";
import { RoomBar } from "./RoomBar";
import { ChatPanel } from "./ChatPanel";
import { EmojiReactions } from "./EmojiReactions";
import { JoinContextBanner } from "./JoinContextBanner";
import { XiangqiBoard } from "./XiangqiBoard";
import { AdvantageBar } from "./AdvantageBar";
import { ChineseSeal } from "./ChineseSeal";
import { OpeningBadge } from "./OpeningBadge";
import { getArchetype } from "../archetypes";
import type { SoundEvent } from "../hooks/useSoundEngine";
import type { RecognizedOpening, OpeningClassification } from "../data/opening-types";

type MobileTab = "moves" | "chat" | "predict";

export interface SpectatorViewProps {
  roomCode: string;
  onBack: () => void;
  displayName?: string;
  playSound?: (event: SoundEvent) => void;
  /** Speak commentary text with archetype voice (voice narration, Phase 17/18) */
  speakCommentary?: (text: string, archetypeId: string) => void;
}

export function SpectatorView({ roomCode, onBack, displayName, playSound, speakCommentary }: SpectatorViewProps) {
  const [showBanner] = useState(true);
  const [mobileTab, setMobileTab] = useState<MobileTab>("moves");
  const prevMoveCountRef = useRef(0);
  const moveListEndRef = useRef<HTMLDivElement>(null);

  const party = useWatchParty({
    roomCode,
    displayName: displayName ?? "Spectator",
  });

  const { room, gameState, chat, prediction, emojis, connectionState, error } = party;

  // Spectator sounds (SC #2: in useEffect, not render phase)
  useEffect(() => {
    const lastMoveCount = gameState?.moveCount ?? 0;
    if (lastMoveCount > prevMoveCountRef.current && playSound) {
      const lastMove = gameState?.moveHistory[gameState.moveHistory.length - 1];
      if (lastMove) {
        if (gameState?.isCheck) playSound("check");
        else playSound("move");
      }
    }
    prevMoveCountRef.current = lastMoveCount;
  }, [gameState?.moveCount, gameState?.isCheck, gameState?.moveHistory, playSound]);

  // Voice narration for spectator commentary (Phase 17, fixed Phase 18 — use actual archetype)
  useEffect(() => {
    if (!speakCommentary || !gameState?.moveHistory.length) return;
    const lastIdx = gameState.moveHistory.length - 1;
    const lastMove = gameState.moveHistory[lastIdx];
    if (lastMove?.commentary) {
      // Even indices = red moves, odd = black
      const archetypeId = lastIdx % 2 === 0 ? gameState.redArchetype : gameState.blackArchetype;
      speakCommentary(lastMove.commentary, archetypeId ?? "scholar");
    }
  }, [gameState?.moveHistory.length, speakCommentary, gameState?.redArchetype, gameState?.blackArchetype]);

  // Auto-scroll move list on new moves (SC #19b)
  useEffect(() => {
    if (typeof moveListEndRef.current?.scrollIntoView === "function") {
      moveListEndRef.current.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [gameState?.moveCount]);

  // Copy room link
  const handleCopyLink = useCallback(() => {
    const url = `${window.location.origin}${window.location.pathname}#/watch/${roomCode}`;
    try { navigator.clipboard?.writeText(url); } catch { /* ignore */ }
  }, [roomCode]);

  // Build RecognizedOpening from broadcast data for late-join spectators (SC#30)
  // Must be before early returns to satisfy React hook rules
  const spectatorOpening: RecognizedOpening | null = useMemo(() => {
    if (!gameState?.openingName) return null;
    return {
      entry: {
        id: "spectator-opening",
        name: gameState.openingName,
        chineseName: gameState.openingNameCN ?? "",
        classification: (gameState.openingClassification ?? "flexible") as OpeningClassification,
        flavorText: "",
        archetypeAffinity: { philosopher: 0.5, tactician: 0.5, scholar: 0.5, trickster: 0.5, general: 0.5 },
        moves: [],
      },
      detectedAtMove: 1,
      side: "red",
    };
  }, [gameState?.openingName, gameState?.openingNameCN, gameState?.openingClassification]);

  // === Error / loading states ===
  if (error && !gameState) {
    return (
      <div className="min-h-screen bg-[var(--bg-primary)] flex items-center justify-center">
        <div className="text-center p-8" data-testid="spectator-error">
          <p className="text-4xl mb-4">⚠️</p>
          <p className="text-sm text-[var(--text-secondary)] mb-2">
            {error === "Room closed" ? "This room has been closed." : "Room unavailable."}
          </p>
          <button
            onClick={onBack}
            className="px-4 py-2 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] cursor-pointer hover:bg-[var(--bg-tertiary)] mt-4"
            data-testid="spectator-back"
          >
            ← Back to Game
          </button>
        </div>
      </div>
    );
  }

  if (!gameState) {
    return (
      <div className="min-h-screen bg-[var(--bg-primary)] flex items-center justify-center">
        <div className="text-center p-8" data-testid="spectator-loading">
          <p className="text-4xl mb-4 animate-pulse">⏳</p>
          <p className="text-sm text-[var(--text-secondary)]">
            Joining room {roomCode}...
          </p>
        </div>
      </div>
    );
  }

  const redArch = getArchetype(gameState.redArchetype);
  const blackArch = getArchetype(gameState.blackArchetype);

  return (
    <div className="min-h-screen bg-[var(--bg-primary)] flex flex-col" data-testid="spectator-view">
      {/* Room bar */}
      <RoomBar
        roomCode={roomCode}
        spectatorCount={room?.spectatorCount ?? 0}
        connectionState={connectionState}
        onLeave={onBack}
        onCopyLink={handleCopyLink}
      />

      {/* Join context banner (SC #44) */}
      {showBanner && gameState.status === "playing" && gameState.moveCount > 0 && (
        <JoinContextBanner
          moveCount={gameState.moveCount}
          redArchetype={gameState.redArchetype}
          blackArchetype={gameState.blackArchetype}
          difficulty={gameState.difficulty}
          spectatorCount={room?.spectatorCount ?? 0}
        />
      )}

      {/* Main content */}
      <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
        {/* Board area (with emoji overlay) */}
        <div className="relative flex-shrink-0 flex flex-col items-center p-4">
          {/* Player info - Black (top) */}
          <div className="flex items-center gap-2 mb-2">
            <ChineseSeal character={blackArch.seal} color={blackArch.auraColor} size={20} />
            <span className="text-xs text-[var(--text-secondary)]">{gameState.blackName}</span>
          </div>

          <div className="relative">
            <XiangqiBoard
              fen={gameState.fen}
              lastMove={gameState.lastMove}
              isCheck={gameState.isCheck}
              isInteractive={false}
              redAuraColor={redArch.auraColor}
              blackAuraColor={blackArch.auraColor}
            />
            <EmojiReactions emojis={emojis} />
          </div>

          {/* Opening badge for spectators (SC#30) */}
          {spectatorOpening && (
            <OpeningBadge
              opening={spectatorOpening}
              moveCount={gameState.moveCount}
              archetypeId={gameState.redArchetype}
              compact
            />
          )}

          {/* Player info - Red (bottom) */}
          <div className="flex items-center gap-2 mt-2">
            <ChineseSeal character={redArch.seal} color={redArch.auraColor} size={20} />
            <span className="text-xs text-[var(--text-secondary)]">{gameState.redName}</span>
          </div>
        </div>

        {/* Mobile tabs (SC #18b) — visible only on small screens */}
        <div className="flex md:hidden border-b border-[var(--border-subtle)]" data-testid="mobile-tabs">
          {(["moves", "chat", "predict"] as MobileTab[]).map(tab => (
            <button
              key={tab}
              onClick={() => setMobileTab(tab)}
              className={`flex-1 py-2 text-xs font-medium text-center cursor-pointer transition-colors ${
                mobileTab === tab
                  ? "text-[var(--text-primary)] border-b-2 border-[var(--accent-primary)]"
                  : "text-[var(--text-tertiary)]"
              }`}
              data-testid={`mobile-tab-${tab}`}
            >
              {tab === "moves" ? "Moves" : tab === "chat" ? "Chat" : "Predict"}
            </button>
          ))}
        </div>

        {/* Desktop: sidebar (eval + move list) — hidden on mobile unless "moves" tab active */}
        <div className={`flex-col flex-1 min-w-0 ${mobileTab === "moves" ? "flex" : "hidden md:flex"}`}>
          {/* Advantage bar */}
          <div className="px-4 py-2">
            <AdvantageBar
              evaluation={gameState.evaluation}
              isGameOver={gameState.status === "game_over"}
              winner={gameState.gameResult?.winner}
            />
          </div>

          {/* Move list */}
          <div className="flex-1 overflow-y-auto px-4" data-testid="spectator-moves">
            {gameState.moveHistory.length === 0 ? (
              <p className="text-xs text-[var(--text-tertiary)] italic text-center py-4">
                Waiting for first move...
              </p>
            ) : (
              <div className="space-y-0.5">
                {gameState.moveHistory.map((move, i) => (
                  <div
                    key={i}
                    className="flex items-center gap-2 text-xs py-0.5"
                    data-testid={`spectator-move-${i}`}
                  >
                    <span className="w-6 text-[var(--text-tertiary)] tabular-nums">
                      {Math.floor(i / 2) + 1}.
                    </span>
                    <span className="font-mono text-[var(--text-primary)]">{move.move}</span>
                    {move.commentary && (
                      <span className="text-[var(--text-tertiary)] truncate">{move.commentary}</span>
                    )}
                  </div>
                ))}
                <div ref={moveListEndRef} />
              </div>
            )}
          </div>

          {/* Game over overlay */}
          {gameState.status === "game_over" && gameState.gameResult && (
            <div className="px-4 py-3 bg-[var(--bg-secondary)] border-t border-[var(--border-subtle)]" data-testid="spectator-game-over">
              <p className="text-sm font-medium text-[var(--text-primary)] text-center">
                {gameState.gameResult.winner === "draw"
                  ? "Game Drawn"
                  : `${gameState.gameResult.winner === "red" ? "Red" : "Black"} Wins!`}
              </p>
              <p className="text-xs text-[var(--text-tertiary)] text-center">
                {gameState.gameResult.reason} · {gameState.moveCount} moves
              </p>
            </div>
          )}
        </div>

        {/* Chat panel — on desktop: fixed 260px right column. On mobile: shown when chat/predict tab active */}
        <div className={`md:w-[260px] flex-shrink-0 border-l border-[var(--border-subtle)] bg-[var(--bg-primary)] ${
          mobileTab === "chat" || mobileTab === "predict" ? "flex flex-col" : "hidden md:flex md:flex-col"
        }`}>
          <ChatPanel
            messages={chat}
            prediction={prediction}
            onSendChat={party.sendChat}
            onPredict={party.makePrediction}
            onSendEmoji={party.sendEmoji}
            chatCooldown={party.chatCooldown}
            isConnected={connectionState === "connected"}
            showPrediction={mobileTab !== "chat"}
          />
        </div>
      </div>
    </div>
  );
}
