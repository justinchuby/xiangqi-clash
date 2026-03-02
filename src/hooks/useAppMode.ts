/**
 * App mode detection hook.
 *
 * Connects to the backend WebSocket on mount and sends HELLO.
 * Server responds with acpAvailable boolean.
 * Mode is determined once per session — no mid-game switching.
 */

import { useState, useEffect, useRef } from "react";
import type { AppMode } from "../types";

interface AppModeState {
  mode: AppMode;
  isConnected: boolean;
  isDetecting: boolean;
}

export function useAppMode(): AppModeState {
  const [mode, setMode] = useState<AppMode>("engine-only");
  const [isConnected, setIsConnected] = useState(false);
  const [isDetecting, setIsDetecting] = useState(true);
  const wsRef = useRef<WebSocket | null>(null);
  const detectedRef = useRef(false);

  useEffect(() => {
    if (detectedRef.current) return;

    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const wsUrl = `${protocol}//${window.location.hostname}:3001/ws`;

    try {
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        setIsConnected(true);
        ws.send(JSON.stringify({ type: "HELLO" }));
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === "HELLO_ACK") {
            detectedRef.current = true;
            setMode(data.acpAvailable ? "full" : "engine-only");
            setIsDetecting(false);
          }
        } catch {
          // Ignore parse errors
        }
      };

      ws.onerror = () => {
        // Server not running — default to engine-only
        detectedRef.current = true;
        setMode("engine-only");
        setIsConnected(false);
        setIsDetecting(false);
      };

      ws.onclose = () => {
        setIsConnected(false);
        if (!detectedRef.current) {
          detectedRef.current = true;
          setMode("engine-only");
          setIsDetecting(false);
        }
      };

      // Timeout: if no response in 5s, default to engine-only
      const timeout = setTimeout(() => {
        if (!detectedRef.current) {
          detectedRef.current = true;
          setMode("engine-only");
          setIsDetecting(false);
        }
      }, 5000);

      return () => {
        clearTimeout(timeout);
        // Don't close the WS — it'll be reused for game communication
      };
    } catch {
      detectedRef.current = true;
      setMode("engine-only");
      setIsDetecting(false);
    }
  }, []);

  return { mode, isConnected, isDetecting };
}
