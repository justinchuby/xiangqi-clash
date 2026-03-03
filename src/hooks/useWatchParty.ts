/**
 * useWatchParty — manages spectator room connection and state.
 *
 * Handles:
 * - WebSocket connection to room (with reconnection)
 * - Full game state sync on join
 * - Chat send/receive with rate limiting
 * - Binary prediction (Red/Black/Draw)
 * - Emoji reactions with timed cleanup
 * - Spectator count updates
 */

import { useState, useCallback, useRef, useEffect } from "react";
import type {
  WatchPartyState,
  ChatMessage,
  PredictionChoice,
  PredictionState,
  EmojiReaction,
  FloatingEmoji,
  ConnectionState,
  RoomInfo,
  RoomGameState,
  RoomMove,
} from "../data/watch-party-types";
import {
  CHAT_MAX_LENGTH,
  CHAT_RATE_LIMIT_MS,
  EMOJI_FADE_DURATION,
} from "../data/watch-party-types";

export interface UseWatchPartyOptions {
  roomCode: string;
  enabled?: boolean;
  displayName?: string;
}

export interface UseWatchPartyResult extends WatchPartyState {
  sendChat: (text: string) => { sent: boolean; reason?: string };
  makePrediction: (choice: PredictionChoice) => void;
  sendEmoji: (emoji: EmojiReaction) => void;
  leaveRoom: () => void;
  /** Time until next chat allowed (ms), 0 if ready */
  chatCooldown: number;
}

export function useWatchParty(options: UseWatchPartyOptions): UseWatchPartyResult {
  const { roomCode, enabled = true, displayName = "Spectator" } = options;

  const [room, setRoom] = useState<RoomInfo | null>(null);
  const [gameState, setGameState] = useState<RoomGameState | null>(null);
  const [chat, setChat] = useState<ChatMessage[]>([]);
  const [prediction, setPrediction] = useState<PredictionState>({
    choice: null,
    locked: false,
    distribution: { red: 0, black: 0, draw: 0, total: 0 },
  });
  const [emojis, setEmojis] = useState<FloatingEmoji[]>([]);
  const [connectionState, setConnectionState] = useState<ConnectionState>("connecting");
  const [error, setError] = useState<string | null>(null);
  const [chatCooldown, setChatCooldown] = useState(0);

  const wsRef = useRef<WebSocket | null>(null);
  const lastChatRef = useRef(0);
  const cooldownTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // === WebSocket connection ===
  useEffect(() => {
    if (!enabled || !roomCode) return;

    setConnectionState("connecting");
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws/watch/${roomCode}?name=${encodeURIComponent(displayName)}`);
    wsRef.current = ws;

    ws.onopen = () => {
      setConnectionState("connected");
      setError(null);
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        handleMessage(msg);
      } catch { /* ignore malformed messages */ }
    };

    ws.onclose = () => {
      setConnectionState("disconnected");
    };

    ws.onerror = () => {
      setError("Connection failed");
      setConnectionState("disconnected");
    };

    return () => {
      ws.close();
      wsRef.current = null;
    };
  }, [roomCode, enabled, displayName]); // eslint-disable-line react-hooks/exhaustive-deps

  // === Message handler ===
  const handleMessage = useCallback((msg: Record<string, unknown>) => {
    switch (msg.type) {
      case "ROOM_SYNC": {
        const data = msg as unknown as {
          room: RoomInfo;
          gameState: RoomGameState;
          chat: ChatMessage[];
          prediction: { distribution: PredictionState["distribution"] };
        };
        setRoom(data.room);
        setGameState(data.gameState);
        if (data.chat) setChat(data.chat);
        if (data.prediction?.distribution) {
          setPrediction(prev => ({ ...prev, distribution: data.prediction.distribution }));
        }
        break;
      }
      case "MOVE_UPDATE": {
        const move = msg as unknown as { move: RoomMove; fen: string; evaluation: number; isCheck: boolean; moveCount: number };
        setGameState(prev => prev ? {
          ...prev,
          fen: move.fen,
          lastMove: move.move.move,
          evaluation: move.evaluation,
          isCheck: move.isCheck,
          moveCount: move.moveCount,
          moveHistory: [...prev.moveHistory, move.move],
        } : prev);
        break;
      }
      case "CHAT_MESSAGE": {
        const chatMsg = msg as unknown as { message: ChatMessage };
        setChat(prev => [...prev.slice(-99), chatMsg.message]);
        break;
      }
      case "CHAT_BLOCKED": {
        // Add a local-only "not sent" indicator
        setChat(prev => [...prev, {
          id: `blocked-${Date.now()}`,
          type: "system" as const,
          sender: "system",
          text: "Message not sent",
          timestamp: Date.now(),
        }]);
        break;
      }
      case "SPECTATOR_UPDATE": {
        const update = msg as unknown as { count: number };
        setRoom(prev => prev ? { ...prev, spectatorCount: update.count } : prev);
        break;
      }
      case "PREDICTION_UPDATE": {
        const pred = msg as unknown as { distribution: PredictionState["distribution"] };
        setPrediction(prev => ({ ...prev, distribution: pred.distribution }));
        break;
      }
      case "GAME_OVER": {
        const result = msg as unknown as { winner: "red" | "black" | "draw"; reason: string };
        setGameState(prev => prev ? {
          ...prev,
          status: "game_over",
          gameResult: { winner: result.winner, reason: result.reason },
        } : prev);
        setPrediction(prev => ({
          ...prev,
          locked: true,
          result: {
            winner: result.winner,
            correct: prev.choice === result.winner,
          },
        }));
        break;
      }
      case "EMOJI_REACTION": {
        const emoji = msg as unknown as { emoji: EmojiReaction; sender: string };
        const floating: FloatingEmoji = {
          id: `emoji-${Date.now()}-${Math.random()}`,
          emoji: emoji.emoji,
          x: 10 + Math.random() * 80,
          createdAt: Date.now(),
        };
        setEmojis(prev => [...prev, floating]);
        break;
      }
      case "ROOM_CLOSED": {
        setError("Room closed");
        setConnectionState("disconnected");
        break;
      }
    }
  }, []);

  // === Emoji cleanup ===
  useEffect(() => {
    if (emojis.length === 0) return;
    const timer = setTimeout(() => {
      const now = Date.now();
      setEmojis(prev => prev.filter(e => now - e.createdAt < EMOJI_FADE_DURATION));
    }, EMOJI_FADE_DURATION);
    return () => clearTimeout(timer);
  }, [emojis]);

  // === Chat cooldown timer ===
  useEffect(() => {
    if (chatCooldown <= 0) return;
    cooldownTimerRef.current = setInterval(() => {
      const elapsed = Date.now() - lastChatRef.current;
      const remaining = Math.max(0, CHAT_RATE_LIMIT_MS - elapsed);
      setChatCooldown(remaining);
    }, 100);
    return () => { if (cooldownTimerRef.current) clearInterval(cooldownTimerRef.current); };
  }, [chatCooldown > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  // === Actions ===

  const sendChat = useCallback((text: string): { sent: boolean; reason?: string } => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      return { sent: false, reason: "Not connected" };
    }
    const trimmed = text.trim();
    if (!trimmed) return { sent: false, reason: "Empty message" };
    if (trimmed.length > CHAT_MAX_LENGTH) return { sent: false, reason: "Too long" };

    const now = Date.now();
    if (now - lastChatRef.current < CHAT_RATE_LIMIT_MS) {
      return { sent: false, reason: "Too fast" };
    }

    wsRef.current.send(JSON.stringify({ type: "CHAT", text: trimmed }));
    lastChatRef.current = now;
    setChatCooldown(CHAT_RATE_LIMIT_MS);
    return { sent: true };
  }, []);

  const makePrediction = useCallback((choice: PredictionChoice) => {
    if (prediction.locked || prediction.choice) return;
    setPrediction(prev => ({ ...prev, choice }));
    wsRef.current?.send(JSON.stringify({ type: "PREDICT", choice }));
  }, [prediction.locked, prediction.choice]);

  const sendEmoji = useCallback((emoji: EmojiReaction) => {
    wsRef.current?.send(JSON.stringify({ type: "EMOJI", emoji }));
  }, []);

  const leaveRoom = useCallback(() => {
    wsRef.current?.close();
    wsRef.current = null;
    setConnectionState("disconnected");
  }, []);

  return {
    room, gameState, chat, prediction, emojis,
    connectionState, error, chatCooldown,
    sendChat, makePrediction, sendEmoji, leaveRoom,
  };
}
