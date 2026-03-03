/**
 * WebSocket hook for communicating with the backend.
 *
 * Manages a persistent WebSocket connection to the Fastify server.
 * Handles reconnection, message dispatch, and typed message callbacks.
 * Game state lives in React — this hook is a communication layer only.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  WSClientMessage,
  WSServerMessage,
  Side,
  PieceType,
} from "../types";

export interface UseWebSocketOptions {
  /** WebSocket server URL. Defaults to auto-detect from window.location. */
  url?: string;
  /** Called when any server message is received */
  onMessage?: (message: WSServerMessage) => void;
  /** Called when connection state changes */
  onConnectionChange?: (connected: boolean) => void;
  /** Called after a reconnection — use to restore server-side state (e.g. mottos) */
  onReconnect?: () => void;
}

export interface UseWebSocketReturn {
  /** Whether the WebSocket is currently connected */
  isConnected: boolean;
  /** Send a typed message to the server */
  send: (message: WSClientMessage) => void;
  /** Request a move from the LLM */
  requestMove: (params: {
    player: Side;
    fen: string;
    legalMoves: string[];
    moveNumber: number;
    gameHistory: string[];
  }) => void;
  /** Request commentary from the LLM */
  requestCommentary: (params: {
    player: Side;
    fen: string;
    move: string;
    moveNumber: number;
    isCapture: boolean;
    isCheck: boolean;
    capturedPiece?: PieceType;
  }) => void;
  /** Request a rival motto generation */
  generateRival: (userMotto: string, userSide: Side) => void;
  /** Set player mottos on the server. Resolves when server acknowledges. */
  setMottos: (red: string, black: string, redArchetype?: string, blackArchetype?: string) => Promise<void>;
  /** Send game config (mode, human side, human archetype, difficulty) to server */
  setGameConfig: (config: { gameMode: string; humanSide?: string; humanArchetypeId?: string; difficulty?: string }) => void;
}

function getDefaultWsUrl(): string {
  if (typeof window === "undefined") return "ws://localhost:3456/ws";
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${window.location.host}/ws`;
}

export function useWebSocket(options: UseWebSocketOptions = {}): UseWebSocketReturn {
  const { url, onMessage, onConnectionChange, onReconnect } = options;
  const [isConnected, setIsConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onMessageRef = useRef(onMessage);
  const onConnectionChangeRef = useRef(onConnectionChange);
  const onReconnectRef = useRef(onReconnect);
  /** Track whether this is a reconnection (not the first connect) */
  const hasConnectedBefore = useRef(false);
  /** Last mottos sent — re-sent on reconnect to restore server state */
  const lastMottosRef = useRef<{ red: string; black: string; redArchetype?: string; blackArchetype?: string } | null>(null);
  /** Pending resolve for SET_MOTTOS STATUS ack */
  const mottoAckResolveRef = useRef<(() => void) | null>(null);
  /** Timeout for SET_MOTTOS ack — prevents hanging forever */
  const mottoAckTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Keep refs up to date without re-running effects
  onMessageRef.current = onMessage;
  onConnectionChangeRef.current = onConnectionChange;
  onReconnectRef.current = onReconnect;

  const connect = useCallback(() => {
    const wsUrl = url ?? getDefaultWsUrl();

    try {
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        setIsConnected(true);
        onConnectionChangeRef.current?.(true);

        // Re-send mottos on reconnect to restore server-side state (H2)
        if (hasConnectedBefore.current) {
          if (lastMottosRef.current) {
            ws.send(JSON.stringify({
              type: "SET_MOTTOS",
              red: lastMottosRef.current.red,
              black: lastMottosRef.current.black,
              redArchetype: lastMottosRef.current.redArchetype,
              blackArchetype: lastMottosRef.current.blackArchetype,
            }));
          }
          onReconnectRef.current?.();
        }
        hasConnectedBefore.current = true;
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data) as WSServerMessage;
          // Resolve pending SET_MOTTOS ack
          if (data.type === "STATUS" && mottoAckResolveRef.current) {
            if (mottoAckTimeoutRef.current) {
              clearTimeout(mottoAckTimeoutRef.current);
              mottoAckTimeoutRef.current = null;
            }
            const resolve = mottoAckResolveRef.current;
            mottoAckResolveRef.current = null;
            resolve();
          }
          onMessageRef.current?.(data);
        } catch {
          // Ignore unparseable messages
        }
      };

      ws.onclose = () => {
        setIsConnected(false);
        onConnectionChangeRef.current?.(false);
        wsRef.current = null;

        // Auto-reconnect after 3 seconds
        reconnectTimerRef.current = setTimeout(() => {
          connect();
        }, 3000);
      };

      ws.onerror = () => {
        // onclose will fire after this
      };
    } catch {
      // Connection failed — retry
      reconnectTimerRef.current = setTimeout(() => {
        connect();
      }, 3000);
    }
  }, [url]);

  useEffect(() => {
    connect();

    return () => {
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
      }
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [connect]);

  const send = useCallback((message: WSClientMessage) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(message));
    }
  }, []);

  const requestMove = useCallback(
    (params: {
      player: Side;
      fen: string;
      legalMoves: string[];
      moveNumber: number;
      gameHistory: string[];
    }) => {
      send({ type: "REQUEST_MOVE", ...params });
    },
    [send],
  );

  const requestCommentary = useCallback(
    (params: {
      player: Side;
      fen: string;
      move: string;
      moveNumber: number;
      isCapture: boolean;
      isCheck: boolean;
      capturedPiece?: PieceType;
    }) => {
      send({ type: "REQUEST_COMMENTARY", ...params });
    },
    [send],
  );

  const generateRival = useCallback(
    (userMotto: string, userSide: Side) => {
      send({ type: "GENERATE_RIVAL", userMotto, userSide });
    },
    [send],
  );

  const setMottos = useCallback(
    (red: string, black: string, redArchetype?: string, blackArchetype?: string): Promise<void> => {
      // Cache mottos + archetypes for re-send on reconnect (H2: motto loss prevention)
      lastMottosRef.current = { red, black, redArchetype, blackArchetype };
      // Send as raw object (not typed WSClientMessage) since SET_MOTTOS with archetypes is server-extended
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: "SET_MOTTOS", red, black, redArchetype, blackArchetype }));
      }

      // Wait for STATUS ack from server before resolving
      return new Promise<void>((resolve) => {
        // Clean up any prior pending ack
        if (mottoAckTimeoutRef.current) {
          clearTimeout(mottoAckTimeoutRef.current);
        }
        mottoAckResolveRef.current = resolve;
        // Safety timeout — don't hang forever if ack never arrives
        mottoAckTimeoutRef.current = setTimeout(() => {
          mottoAckTimeoutRef.current = null;
          if (mottoAckResolveRef.current) {
            mottoAckResolveRef.current = null;
            resolve(); // Proceed anyway after timeout
          }
        }, 5000);
      });
    },
    [send],
  );

  const setGameConfig = useCallback(
    (config: { gameMode: string; humanSide?: string; humanArchetypeId?: string; difficulty?: string }) => {
      send({ type: "SET_GAME_CONFIG", ...config } as unknown as WSClientMessage);
    },
    [send],
  );

  return {
    isConnected,
    send,
    requestMove,
    requestCommentary,
    generateRival,
    setMottos,
    setGameConfig,
  };
}
