/**
 * useHostRoom — manages the host side of a Watch Party room.
 *
 * Creates a room via the main WebSocket, receives spectator events,
 * and sends move/state broadcasts.
 *
 * Phase 14 — Watch Party.
 */

import { useState, useCallback, useRef, useEffect } from "react";
import type { ChatMessage } from "../data/watch-party-types";

export interface UseHostRoomOptions {
  /** The existing game WebSocket send function (type-cast for room messages) */
  sendWs: (msg: Record<string, unknown>) => void;
  /** Whether the WS is connected */
  isConnected: boolean;
}

export interface UseHostRoomResult {
  /** Whether a room is active */
  isActive: boolean;
  /** Room code (null if no room) */
  roomCode: string | null;
  /** Current spectator count */
  spectatorCount: number;
  /** Chat messages from spectators */
  chatMessages: ChatMessage[];
  /** Whether first spectator has joined (for toast) */
  firstJoined: boolean;
  /** Create a new room */
  createRoom: () => void;
  /** Close the room */
  closeRoom: () => void;
  /** Handle a WS message from the server */
  handleMessage: (msg: Record<string, unknown>) => boolean;
  /** Broadcast a move to spectators */
  broadcastMove: (move: Record<string, unknown>) => void;
  /** Update game state in the room */
  updateGameState: (state: Record<string, unknown>) => void;
}

export function useHostRoom({ sendWs, isConnected }: UseHostRoomOptions): UseHostRoomResult {
  const [roomCode, setRoomCode] = useState<string | null>(null);
  const [spectatorCount, setSpectatorCount] = useState(0);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [firstJoined, setFirstJoined] = useState(false);
  const roomCodeRef = useRef<string | null>(null);

  // Sync ref for use in callbacks
  useEffect(() => { roomCodeRef.current = roomCode; }, [roomCode]);

  const createRoom = useCallback(() => {
    if (!isConnected || roomCode) return;
    sendWs({ type: "CREATE_ROOM" });
  }, [isConnected, roomCode, sendWs]);

  const closeRoom = useCallback(() => {
    if (!roomCode) return;
    sendWs({ type: "CLOSE_ROOM", roomId: roomCode });
    setRoomCode(null);
    setSpectatorCount(0);
    setChatMessages([]);
    setFirstJoined(false);
  }, [roomCode, sendWs]);

  const broadcastMove = useCallback((move: Record<string, unknown>) => {
    if (!roomCodeRef.current) return;
    sendWs({ type: "MOVE_BROADCAST", roomId: roomCodeRef.current, move });
  }, [sendWs]);

  const updateGameState = useCallback((state: Record<string, unknown>) => {
    if (!roomCodeRef.current) return;
    sendWs({ type: "GAME_STATE_UPDATE", roomId: roomCodeRef.current, state });
  }, [sendWs]);

  /** Process server messages. Returns true if message was consumed. */
  const handleMessage = useCallback((msg: Record<string, unknown>): boolean => {
    switch (msg.type) {
      case "ROOM_CREATED":
        setRoomCode(msg.roomId as string);
        setSpectatorCount(0);
        setChatMessages([]);
        setFirstJoined(false);
        return true;

      case "SPECTATOR_JOINED":
        setSpectatorCount(msg.count as number);
        if (!firstJoined) setFirstJoined(true);
        return true;

      case "SPECTATOR_LEFT":
        setSpectatorCount(msg.count as number);
        return true;

      case "ROOM_CHAT": {
        const chatMsg = msg.message as ChatMessage;
        if (chatMsg) {
          setChatMessages(prev => [...prev.slice(-49), chatMsg]);
        }
        return true;
      }

      default:
        return false;
    }
  }, [firstJoined]);

  return {
    isActive: roomCode !== null,
    roomCode,
    spectatorCount,
    chatMessages,
    firstJoined,
    createRoom,
    closeRoom,
    handleMessage,
    broadcastMove,
    updateGameState,
  };
}
