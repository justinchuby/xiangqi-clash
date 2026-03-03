/**
 * Replay codec — encode/decode ReplayData to/from URL-safe strings.
 *
 * Pipeline: ReplayData → JSON → pako deflate → base64url
 * Reverse:  base64url → pako inflate → JSON → ReplayData
 *
 * Uses pako (zlib) for compression. Typical 40-move game:
 * ~600 bytes JSON → ~340 chars base64url (fits in URL easily).
 *
 * Version-tagged: decoder checks version and rejects unknown versions.
 */

import { deflate, inflate } from "pako";
import type { ReplayData } from "./replay-types";
import { REPLAY_VERSION } from "./replay-types";

// === Base64url encoding (RFC 4648 §5) ===

/** Standard base64 → base64url (URL-safe, no padding) */
function toBase64url(base64: string): string {
  return base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Base64url → standard base64 (restore padding) */
function fromBase64url(b64url: string): string {
  let base64 = b64url.replace(/-/g, "+").replace(/_/g, "/");
  // Restore padding
  const pad = base64.length % 4;
  if (pad === 2) base64 += "==";
  else if (pad === 3) base64 += "=";
  return base64;
}

/** Uint8Array → base64 string (browser-compatible) */
function uint8ToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

/** base64 string → Uint8Array */
function base64ToUint8(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

// === Public API ===

/**
 * Encode ReplayData into a URL-safe compressed string.
 * @throws Error if compression fails
 */
export function encodeReplay(data: ReplayData): string {
  const json = JSON.stringify(data);
  const compressed = deflate(new TextEncoder().encode(json));
  return toBase64url(uint8ToBase64(compressed));
}

/** Maximum decompressed replay size (100KB) — prevents decompression bombs */
const MAX_INFLATE_SIZE = 100_000;

/**
 * Decode a URL-safe compressed string back into ReplayData.
 * @throws Error if decompression, parsing, or version check fails
 */
export function decodeReplay(encoded: string): ReplayData {
  const base64 = fromBase64url(encoded);
  const compressed = base64ToUint8(base64);
  const decompressed = inflate(compressed);

  // Guard against decompression bombs
  if (decompressed.byteLength > MAX_INFLATE_SIZE) {
    throw new Error(`Replay data too large: ${decompressed.byteLength} bytes (max ${MAX_INFLATE_SIZE})`);
  }

  const json = new TextDecoder().decode(decompressed);
  const data = JSON.parse(json) as ReplayData;

  // Version check — reject unknown future versions
  if (typeof data.version !== "number" || data.version > REPLAY_VERSION) {
    throw new Error(
      `Unsupported replay version: ${data.version} (max supported: ${REPLAY_VERSION})`,
    );
  }

  // Basic structure validation
  if (!data.moves || !Array.isArray(data.moves)) {
    throw new Error("Invalid replay: missing moves array");
  }
  if (!data.redArchetype || !data.blackArchetype) {
    throw new Error("Invalid replay: missing archetype data");
  }
  if (!data.winner) {
    throw new Error("Invalid replay: missing winner");
  }

  return data;
}

// === URL helpers ===

/** URL prefix for replay hash routes */
export const REPLAY_HASH_PREFIX = "#/replay/";

/**
 * Build a full replay URL from ReplayData.
 * Uses hash routing: #/replay/DATA
 */
export function buildReplayUrl(data: ReplayData): string {
  const encoded = encodeReplay(data);
  return `${window.location.origin}${window.location.pathname}${REPLAY_HASH_PREFIX}${encoded}`;
}

/**
 * Extract replay data from the current URL hash if present.
 * Returns null if not a replay URL or if decoding fails.
 */
export function parseReplayFromHash(hash: string): ReplayData | null {
  if (!hash.startsWith(REPLAY_HASH_PREFIX)) return null;
  const encoded = hash.slice(REPLAY_HASH_PREFIX.length);
  if (!encoded) return null;
  try {
    return decodeReplay(encoded);
  } catch {
    return null;
  }
}
