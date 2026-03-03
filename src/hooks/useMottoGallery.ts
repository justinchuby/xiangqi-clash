/**
 * useMottoGallery — fetches gallery mottos with filtering, sorting, pagination.
 *
 * - Fetches on mount with current filters
 * - Supports like/flag/import actions (optimistic UI updates)
 * - Anonymous client ID for tracking own mottos + liked/flagged state
 * - Load more pagination (append to existing list)
 */

import { useState, useEffect, useCallback, useRef } from "react";
import type { GalleryMotto, GallerySortBy } from "../data/gallery-types";
import type { ArchetypeId } from "../archetypes";
import {
  GALLERY_API,
  GALLERY_PAGE_SIZE,
  CLIENT_ID_KEY,
} from "../data/gallery-types";

// === Client ID management ===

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

// === Hook options ===

export interface UseMottoGalleryOptions {
  enabled?: boolean;
  archetype?: ArchetypeId | "all";
  sort?: GallerySortBy;
  search?: string;
}

export interface UseMottoGalleryResult {
  mottos: GalleryMotto[];
  total: number;
  hasMore: boolean;
  isLoading: boolean;
  isLoadingMore: boolean;
  error: string | null;
  /** Load next page (appends to list) */
  loadMore: () => void;
  /** Refresh from page 1 */
  refresh: () => void;
  /** Like a motto (toggle) */
  likeMotto: (id: string) => Promise<void>;
  /** Flag a motto */
  flagMotto: (id: string) => Promise<void>;
  /** Import a motto (increments import count) */
  importMotto: (id: string) => Promise<void>;
  /** Submit a new motto to the gallery */
  submitMotto: (text: string, archetype: ArchetypeId, displayName?: string) => Promise<boolean>;
}

export function useMottoGallery(options: UseMottoGalleryOptions = {}): UseMottoGalleryResult {
  const { enabled = true, archetype = "all", sort = "popular", search = "" } = options;

  const [mottos, setMottos] = useState<GalleryMotto[]>([]);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [page, setPage] = useState(1);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const clientId = useRef(getClientId()).current;

  // Build query string from filters
  const buildUrl = useCallback((pageNum: number): string => {
    const params = new URLSearchParams();
    params.set("offset", String((pageNum - 1) * GALLERY_PAGE_SIZE));
    params.set("limit", String(GALLERY_PAGE_SIZE));
    params.set("sort", sort);
    params.set("clientId", clientId);
    if (archetype !== "all") params.set("archetype", archetype);
    if (search.trim()) params.set("search", search.trim());
    return `${GALLERY_API}?${params}`;
  }, [archetype, sort, search, clientId]);

  // Fetch mottos (page 1 = replace, page N = append)
  const fetchMottos = useCallback(async (pageNum: number, append: boolean) => {
    if (!enabled) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    if (append) setIsLoadingMore(true);
    else setIsLoading(true);

    try {
      const res = await fetch(buildUrl(pageNum), { signal: controller.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const newMottos: GalleryMotto[] = data.mottos ?? [];

      if (append) {
        setMottos(prev => [...prev, ...newMottos]);
      } else {
        setMottos(newMottos);
      }
      setTotal(data.total ?? 0);
      setHasMore(data.hasMore ?? false);
      setPage(pageNum);
      setError(null);
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
      setError((e as Error).message || "Failed to load gallery");
    } finally {
      if (append) setIsLoadingMore(false);
      else setIsLoading(false);
    }
  }, [enabled, buildUrl]);

  // Re-fetch on filter/sort change
  useEffect(() => {
    fetchMottos(1, false);
    return () => { abortRef.current?.abort(); };
  }, [fetchMottos]);

  const loadMore = useCallback(() => {
    if (hasMore && !isLoadingMore) fetchMottos(page + 1, true);
  }, [hasMore, isLoadingMore, page, fetchMottos]);

  const refresh = useCallback(() => {
    fetchMottos(1, false);
  }, [fetchMottos]);

  // === Actions ===

  const likeMotto = useCallback(async (id: string) => {
    // Optimistic update
    setMottos(prev => prev.map(m =>
      m.id === id ? { ...m, isLiked: !m.isLiked, likes: m.isLiked ? m.likes - 1 : m.likes + 1 } : m
    ));
    try {
      const res = await fetch(`${GALLERY_API}/${id}/like`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clientId }),
      });
      if (!res.ok) {
        // Revert on failure
        setMottos(prev => prev.map(m =>
          m.id === id ? { ...m, isLiked: !m.isLiked, likes: m.isLiked ? m.likes - 1 : m.likes + 1 } : m
        ));
      }
    } catch {
      // Revert on error
      setMottos(prev => prev.map(m =>
        m.id === id ? { ...m, isLiked: !m.isLiked, likes: m.isLiked ? m.likes - 1 : m.likes + 1 } : m
      ));
    }
  }, [clientId]);

  const flagMotto = useCallback(async (id: string) => {
    setMottos(prev => prev.map(m =>
      m.id === id ? { ...m, isFlagged: true, flags: m.flags + 1 } : m
    ));
    try {
      await fetch(`${GALLERY_API}/${id}/flag`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clientId }),
      });
    } catch {
      // Silent failure — flag is local-optimistic
    }
  }, [clientId]);

  const importMotto = useCallback(async (id: string) => {
    setMottos(prev => prev.map(m =>
      m.id === id ? { ...m, imports: m.imports + 1 } : m
    ));
    try {
      await fetch(`${GALLERY_API}/${id}/import`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clientId }),
      });
    } catch {
      // Silent failure
    }
  }, [clientId]);

  const submitMotto = useCallback(async (text: string, archetype: ArchetypeId, displayName?: string): Promise<boolean> => {
    try {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const res = await fetch(GALLERY_API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, text, archetype, displayName, clientId }),
      });
      if (!res.ok) return false;
      // Refresh to show new motto
      fetchMottos(1, false);
      return true;
    } catch {
      return false;
    }
  }, [clientId, fetchMottos]);

  return {
    mottos, total, hasMore, isLoading, isLoadingMore, error,
    loadMore, refresh, likeMotto, flagMotto, importMotto, submitMotto,
  };
}
