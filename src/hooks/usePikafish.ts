/**
 * React hook for managing the Pikafish engine Web Worker.
 *
 * Handles:
 * - Worker lifecycle (init, destroy)
 * - WASM loading progress
 * - Analysis requests with movetime and MultiPV
 * - Error recovery (worker crash → respawn)
 * - Cleanup on unmount
 */

import { useCallback, useEffect, useRef, useState } from "react";
import type { PikafishCandidate } from "../types";
import type {
  WorkerInMessage,
  WorkerOutMessage,
} from "../engine/worker-protocol";

export type EngineStatus = "idle" | "loading" | "ready" | "analyzing" | "error";

interface UsePikafishOptions {
  /** URL to the Pikafish WASM JS loader (optional; mock if omitted) */
  wasmJsUrl?: string;
  /** Auto-initialize on mount (default: true) */
  autoInit?: boolean;
}

interface UsePikafishReturn {
  status: EngineStatus;
  engineName: string | null;
  loadProgress: number;
  loadMessage: string;
  error: string | null;
  /** Request engine analysis of a position */
  analyze: (fen: string, movetime?: number, multipv?: number) => void;
  /** Stop current analysis */
  stop: () => void;
  /** Latest analysis result */
  result: { bestMove: string; candidates: PikafishCandidate[] } | null;
  /** Re-initialize the engine (after crash) */
  reinit: () => void;
}

export function usePikafish(options: UsePikafishOptions = {}): UsePikafishReturn {
  const { wasmJsUrl, autoInit = true } = options;

  const [status, setStatus] = useState<EngineStatus>("idle");
  const [engineName, setEngineName] = useState<string | null>(null);
  const [loadProgress, setLoadProgress] = useState(0);
  const [loadMessage, setLoadMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    bestMove: string;
    candidates: PikafishCandidate[];
  } | null>(null);

  const workerRef = useRef<Worker | null>(null);
  const analyzeResolveRef = useRef<((r: { bestMove: string; candidates: PikafishCandidate[] }) => void) | null>(null);

  const createWorker = useCallback(() => {
    // Clean up existing worker
    if (workerRef.current) {
      workerRef.current.terminate();
      workerRef.current = null;
    }

    const worker = new Worker(
      new URL("../engine/pikafish-worker.ts", import.meta.url),
      { type: "module" },
    );

    worker.onmessage = (event: MessageEvent<WorkerOutMessage>) => {
      const msg = event.data;

      switch (msg.type) {
        case "READY":
          setStatus("ready");
          setEngineName(msg.engineName);
          setError(null);
          break;

        case "PROGRESS":
          setLoadProgress(msg.percent);
          setLoadMessage(msg.message);
          break;

        case "RESULT":
          setStatus("ready");
          setResult({ bestMove: msg.bestMove, candidates: msg.candidates });
          if (analyzeResolveRef.current) {
            analyzeResolveRef.current({ bestMove: msg.bestMove, candidates: msg.candidates });
            analyzeResolveRef.current = null;
          }
          break;

        case "ERROR":
          if (msg.fatal) {
            setStatus("error");
          }
          setError(msg.message);
          break;

        case "INFO":
          // Debug info — could be forwarded to console in dev mode
          break;
      }
    };

    worker.onerror = (event) => {
      setStatus("error");
      setError(`Worker crashed: ${event.message}`);
    };

    workerRef.current = worker;
    return worker;
  }, []);

  const initEngine = useCallback(() => {
    const worker = createWorker();
    setStatus("loading");
    setLoadProgress(0);
    setError(null);

    const msg: WorkerInMessage = {
      type: "INIT",
      wasmJsUrl,
    };
    worker.postMessage(msg);
  }, [createWorker, wasmJsUrl]);

  const analyze = useCallback(
    (fen: string, movetime = 500, multipv = 3) => {
      if (!workerRef.current) return;
      setStatus("analyzing");
      setResult(null);

      const msg: WorkerInMessage = {
        type: "ANALYZE",
        fen,
        movetime,
        multipv,
      };
      workerRef.current.postMessage(msg);
    },
    [],
  );

  const stop = useCallback(() => {
    if (!workerRef.current) return;
    const msg: WorkerInMessage = { type: "STOP" };
    workerRef.current.postMessage(msg);
  }, []);

  const reinit = useCallback(() => {
    initEngine();
  }, [initEngine]);

  // Auto-init on mount
  useEffect(() => {
    if (autoInit) {
      initEngine();
    }

    return () => {
      if (workerRef.current) {
        const msg: WorkerInMessage = { type: "DESTROY" };
        workerRef.current.postMessage(msg);
        workerRef.current.terminate();
        workerRef.current = null;
      }
    };
  }, [autoInit, initEngine]);

  return {
    status,
    engineName,
    loadProgress,
    loadMessage,
    error,
    analyze,
    stop,
    result,
    reinit,
  };
}
