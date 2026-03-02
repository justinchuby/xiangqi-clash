/**
 * Message protocol between main thread and Pikafish Web Worker.
 *
 * The worker wraps the Pikafish WASM engine and communicates via postMessage.
 * All messages are typed for safety.
 */

import type { PikafishCandidate } from "../types";

// === Main Thread → Worker Messages ===

export interface WorkerInit {
  type: "INIT";
  /** URL to the WASM JS loader (e.g. "/engine/pikafish.js") */
  wasmJsUrl?: string;
}

export interface WorkerAnalyze {
  type: "ANALYZE";
  /** Position in Xiangqi FEN */
  fen: string;
  /** Thinking time in ms (default: 500) */
  movetime: number;
  /** Number of top moves to return (default: 3) */
  multipv: number;
}

export interface WorkerStop {
  type: "STOP";
}

export interface WorkerDestroy {
  type: "DESTROY";
}

export type WorkerInMessage = WorkerInit | WorkerAnalyze | WorkerStop | WorkerDestroy;

// === Worker → Main Thread Messages ===

export interface WorkerReady {
  type: "READY";
  engineName: string;
}

export interface WorkerProgress {
  type: "PROGRESS";
  /** 0-100 progress percentage for WASM loading */
  percent: number;
  message: string;
}

export interface WorkerResult {
  type: "RESULT";
  bestMove: string;
  candidates: PikafishCandidate[];
}

export interface WorkerError {
  type: "ERROR";
  message: string;
  fatal: boolean;
}

export interface WorkerInfo {
  type: "INFO";
  /** Raw UCI info line for debugging */
  line: string;
}

export type WorkerOutMessage =
  | WorkerReady
  | WorkerProgress
  | WorkerResult
  | WorkerError
  | WorkerInfo;
