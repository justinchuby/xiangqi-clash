/**
 * useWatchParty — manages spectator room connection and state.
 *
 * Handles:
 * - WebSocket connection to room
 * - JOIN_ROOM handshake after connect (H2)
 * - Full game state sync on join
 * - Chat send/receive with rate limiting
 * - Binary prediction (Red/Black/Draw)
 * - Emoji reactions with timed cleanup
 * - Spectator count updates
 *
 * Wire format defined in watch-party-protocol.ts (server-authoritative).
 * This hook transforms wire shapes → client-side types in watch-party-types.ts.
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
import { WP_CLIENT, WP_SERVER } from "../data/watch-party-protocol";
import type {
  WireBroadcastMove,
  WireChatMessage,
  WireRoomGameState,
} from "../data/watch-party-protocol";
import type { ArchetypeId } from "../archetypes";
import { CLIENT_ID_KEY } from "../data/gallery-types";

// === Helpers ===

/** Get or create a persistent anonymous client ID (shared with gallery) */
function getClientId(): string {
  try {
    let id = localStorage.getItem(CLIENT_ID_KEY);
    if (!id) {
      id = crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      localStorage.setItem(CLIENT_ID_KEY, id);
    }
    return id;
  } catch {
    return `anon-${Date.now()}`;
  }
}

/** Transform server BroadcastMove → client RoomMove */
function toRoomMove(m: WireBroadcastMove): RoomMove {
  return {
    move: m.ucci,
    player: m.side,
    evaluation: m.evaluation ?? 0,
    commentary: m.commentary,
  };
}

/** Transform server ChatMessage → client ChatMessage */
function toChatMessage(m: WireChatMessage): ChatMessage {
  return {
    id: m.id,
    type: "chat",
    sender: m.displayName,
    text: m.text,
    timestamp: m.timestamp,
  };
}

/** Transform server prediction distribution → client distribution */
function toDistribution(p: Record<string, number>): PredictionState["distribution"] {
  const red = p.red || 0;
  const black = p.black || 0;
  const draw = p.draw || 0;
  return { red, black, draw, total: red + black + draw };
}

/** Transform server RoomGameState → client RoomGameState */
function toGameState(s: WireRoomGameState): RoomGameState {
  const lastMove = s.moves.length > 0 ? s.moves[s.moves.length - 1] : null;
  return {
    fen: s.currentFen,
    moveCount: s.moves.length,
    moveHistory: s.moves.map(toRoomMove),
    redArchetype: s.players.red.archetype as ArchetypeId,
    blackArchetype: s.players.black.archetype as ArchetypeId,
    redName: s.players.red.displayName,
    blackName: s.players.black.displayName,
    difficulty: s.difficulty,
    evaluation: lastMove?.evaluation ?? 0,
    lastMove: lastMove?.ucci ?? null,
    isCheck: false,
    status: s.status,
    gameResult: s.result ? { winner: s.result.winner, reason: s.result.reason } : undefined,
  };
}

/** Transform server RoomGameState → client RoomInfo */
function toRoomInfo(s: WireRoomGameState, roomCode: string, spectatorCount: number): RoomInfo {
  return {
    roomCode,
    hostName: s.players.red.displayName,
    spectatorCount,
    status: s.status,
    createdAt: s.startedAt,
  };
}

// === Hook ===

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
  const clientIdRef = useRef(getClientId());

  // === WebSocket connection ===
  useEffect(() => {
    if (!enabled || !roomCode) return;

    setConnectionState("connecting");
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws/watch/${roomCode}`);
    wsRef.current = ws;

    ws.onopen = () => {
      setConnectionState("connected");
      setError(null);
      // H2: Server requires JOIN_ROOM as first message after connect
      ws.send(JSON.stringify({
        type: WP_CLIENT.JOIN_ROOM,
        clientId: clientIdRef.current,
        displayName,
      }));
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

  // === Message handler — uses server-authoritative type names ===
  const handleMessage = useCallback((msg: Record<string, unknown>) => {
    switch (msg.type) {
      // H6: Server sends ROOM_STATE (not ROOM_SYNC) with server-shaped fields
      case WP_SERVER.ROOM_STATE: {
        const data = msg as unknown as {
          room: WireRoomGameState;
          chat: WireChatMessage[];
          predictions: Record<string, number>;
          spectatorCount: number;
        };
        setRoom(toRoomInfo(data.room, roomCode, data.spectatorCount));
        setGameState(toGameState(data.room));
        if (data.chat) setChat(data.chat.map(toChatMessage));
        if (data.predictions) {
          setPrediction(prev => ({ ...prev, distribution: toDistribution(data.predictions) }));
        }
        break;
      }
      // H4: Server sends ROOM_MOVE (not MOVE_UPDATE) with BroadcastMove shape
      case WP_SERVER.ROOM_MOVE: {
        const data = msg as unknown as { move: WireBroadcastMove };
        const roomMove = toRoomMove(data.move);
        setGameState(prev => prev ? {
          ...prev,
          fen: data.move.fen,
          lastMove: data.move.ucci,
          evaluation: data.move.evaluation ?? prev.evaluation,
          isCheck: false,
          moveCount: prev.moveCount + 1,
          moveHistory: [...prev.moveHistory, roomMove],
        } : prev);
        break;
      }
      // H4: Server sends ROOM_GAME_UPDATE for state changes
      case WP_SERVER.ROOM_GAME_UPDATE: {
        const data = msg as unknown as { state: Partial<WireRoomGameState> };
        setGameState(prev => {
          if (!prev) return prev;
          const updated = { ...prev };
          if (data.state.status) updated.status = data.state.status;
          if (data.state.currentFen) updated.fen = data.state.currentFen;
          if (data.state.result) {
            updated.gameResult = { winner: data.state.result.winner, reason: data.state.result.reason };
            updated.status = "game_over";
          }
          return updated;
        });
        break;
      }
      // H4+H5: Server sends ROOM_CHAT (not CHAT_MESSAGE) with server ChatMessage shape
      case WP_SERVER.ROOM_CHAT: {
        const data = msg as unknown as { message: WireChatMessage };
        setChat(prev => [...prev.slice(-99), toChatMessage(data.message)]);
        break;
      }
      // CHAT_BLOCKED — sender feedback (SC #43)
      case WP_SERVER.CHAT_BLOCKED: {
        setChat(prev => [...prev, {
          id: `blocked-${Date.now()}`,
          type: "system" as const,
          sender: "system",
          text: "Message not sent",
          timestamp: Date.now(),
        }]);
        break;
      }
      // H4: Server sends ROOM_SPECTATOR_COUNT (not SPECTATOR_UPDATE)
      case WP_SERVER.ROOM_SPECTATOR_COUNT: {
        const data = msg as unknown as { count: number };
        setRoom(prev => prev ? { ...prev, spectatorCount: data.count } : prev);
        break;
      }
      // H4: Server sends ROOM_PREDICTION_UPDATE (not PREDICTION_UPDATE)
      case WP_SERVER.ROOM_PREDICTION_UPDATE: {
        const data = msg as unknown as { predictions: Record<string, number> };
        setPrediction(prev => ({ ...prev, distribution: toDistribution(data.predictions) }));
        break;
      }
      // H4: Server sends ROOM_PREDICTION_RESULT (not GAME_OVER) — personalized
      case WP_SERVER.ROOM_PREDICTION_RESULT: {
        const data = msg as unknown as {
          winner: "red" | "black" | "draw";
          distribution: Record<string, number>;
          yourPrediction: string | null;
          correct: boolean | null;
        };
        setGameState(prev => prev ? {
          ...prev,
          status: "game_over",
          gameResult: { winner: data.winner, reason: "" },
        } : prev);
        setPrediction(prev => ({
          ...prev,
          locked: true,
          distribution: toDistribution(data.distribution),
          result: data.yourPrediction ? {
            winner: data.winner,
            correct: data.correct === true,
          } : undefined,
        }));
        break;
      }
      case WP_SERVER.EMOJI_REACTION: {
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
      case WP_SERVER.ROOM_CLOSED: {
        setError("Room closed");
        setConnectionState("disconnected");
        break;
      }
    }
  }, [roomCode]);

  // === Emoji cleanup ===
  useEffect(() => {
    if (emojis.length === 0) return;
    const timer = setTimeout(() => {
      const now = Date.now();
      setEmojis(prev => prev.filter(e => now - e.createdAt < EMOJI_FADE_DURATION));
    }, EMOJI_FADE_DURATION);
    return () => clearTimeout(timer);
  }, [emojis]);

  // === Chat cooldown timer (M2: extract boolean to avoid dep array anti-pattern) ===
  const isOnCooldown = chatCooldown > 0;
  useEffect(() => {
    if (!isOnCooldown) return;
    cooldownTimerRef.current = setInterval(() => {
      const elapsed = Date.now() - lastChatRef.current;
      const remaining = Math.max(0, CHAT_RATE_LIMIT_MS - elapsed);
      setChatCooldown(remaining);
    }, 100);
    return () => { if (cooldownTimerRef.current) clearInterval(cooldownTimerRef.current); };
  }, [isOnCooldown]);

  // === Actions ===

  // H3: Send CHAT_MESSAGE (not CHAT) — server expects this type name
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

    wsRef.current.send(JSON.stringify({ type: WP_CLIENT.CHAT_MESSAGE, text: trimmed }));
    lastChatRef.current = now;
    setChatCooldown(CHAT_RATE_LIMIT_MS);
    return { sent: true };
  }, []);

  // H3: Send SET_PREDICTION (not PREDICT) with `prediction` field (not `choice`)
  const makePrediction = useCallback((choice: PredictionChoice) => {
    if (prediction.locked || prediction.choice) return;
    setPrediction(prev => ({ ...prev, choice }));
    wsRef.current?.send(JSON.stringify({
      type: WP_CLIENT.SET_PREDICTION,
      prediction: choice,
      clientId: clientIdRef.current,
    }));
  }, [prediction.locked, prediction.choice]);

  const sendEmoji = useCallback((emoji: EmojiReaction) => {
    wsRef.current?.send(JSON.stringify({ type: WP_CLIENT.EMOJI_REACTION, emoji }));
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

