/**
 * GalleryPage — main container for Phase 13 Motto Gallery.
 *
 * Desktop: Two-column card grid with filter sidebar.
 * Mobile: Single-column with filter bar at top.
 *
 * Includes: archetype filter tabs (aura-colored), sort pills,
 * debounced search, loading skeleton, error/empty states,
 * flag confirmation dialog, load-more pagination.
 */

import { useState, useCallback, useMemo, useRef, useEffect } from "react";
import { useMottoGallery } from "../hooks/useMottoGallery";
import { MottoCard } from "./MottoCard";
import { FlagConfirmDialog } from "./FlagConfirmDialog";
import { ChineseSeal } from "./ChineseSeal";
import { ARCHETYPE_IDS, getArchetype, type ArchetypeId } from "../archetypes";
import type { GallerySortBy, GalleryMotto } from "../data/gallery-types";
import { SORT_OPTIONS } from "../data/gallery-types";

export interface GalleryPageProps {
  onBack: () => void;
  /** Called when user imports a motto — navigates to editor with pre-fill */
  onImportMotto?: (motto: string, archetypeId: ArchetypeId) => void;
}

export function GalleryPage({ onBack, onImportMotto }: GalleryPageProps) {
  // === Filter state ===
  const [archetypeFilter, setArchetypeFilter] = useState<ArchetypeId | "all">("all");
  const [sortBy, setSortBy] = useState<GallerySortBy>("popular");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [flagTarget, setFlagTarget] = useState<string | null>(null);

  // Debounce search input (300ms)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    debounceRef.current = setTimeout(() => setDebouncedSearch(searchInput), 300);
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [searchInput]);

  const {
    mottos, total, hasMore, isLoading, isLoadingMore, error,
    loadMore, refresh, likeMotto, flagMotto, importMotto,
  } = useMottoGallery({
    archetype: archetypeFilter,
    sort: sortBy,
    search: debouncedSearch,
  });

  // === Flag confirmation flow (SC #49) ===
  const handleFlagClick = useCallback((id: string) => {
    setFlagTarget(id);
  }, []);

  const handleFlagConfirm = useCallback(() => {
    if (flagTarget) {
      flagMotto(flagTarget);
      setFlagTarget(null);
    }
  }, [flagTarget, flagMotto]);

  const handleFlagCancel = useCallback(() => {
    setFlagTarget(null);
  }, []);

  // === Import flow ===
  const handleImport = useCallback((id: string) => {
    const motto = mottos.find(m => m.id === id);
    if (!motto) return;
    importMotto(id);
    if (onImportMotto) {
      // Store in sessionStorage for MottoEditor pickup
      try {
        sessionStorage.setItem("xiangqi-gallery-import", JSON.stringify({
          motto: motto.motto,
          archetypeId: motto.archetypeId,
        }));
      } catch { /* ignore */ }
      onImportMotto(motto.motto, motto.archetypeId as ArchetypeId);
    }
  }, [mottos, importMotto, onImportMotto]);

  // === Archetype filter tabs ===
  const archetypeTabs = useMemo(() => [
    { id: "all" as const, label: "All", color: "var(--text-primary)" },
    ...ARCHETYPE_IDS.map(id => {
      const arch = getArchetype(id);
      return { id, label: arch.name, color: arch.auraColor, seal: arch.seal };
    }),
  ], []);

  // === Error state ===
  if (error && !isLoading && mottos.length === 0) {
    return (
      <div className="min-h-screen bg-[var(--bg-primary)] flex items-center justify-center">
        <div className="text-center p-8" data-testid="gallery-error">
          <p className="text-4xl mb-4">⚠️</p>
          <p className="text-sm text-[var(--text-secondary)] mb-2">
            Gallery unavailable.
          </p>
          <p className="text-xs text-[var(--text-tertiary)] mb-4">
            The server may be offline.
          </p>
          <div className="flex gap-3 justify-center">
            <button
              onClick={refresh}
              className="px-4 py-2 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] cursor-pointer hover:bg-[var(--bg-tertiary)]"
              data-testid="gallery-retry"
            >
              ↻ Retry
            </button>
            <button
              onClick={onBack}
              className="px-4 py-2 rounded-lg text-sm text-[var(--text-secondary)] cursor-pointer hover:text-[var(--text-primary)]"
              data-testid="gallery-back-error"
            >
              ← Back to Game
            </button>
          </div>
        </div>
      </div>
    );
  }

  // === Empty state (0 mottos after load) ===
  if (!isLoading && !error && mottos.length === 0 && total === 0 && !debouncedSearch) {
    return (
      <div className="min-h-screen bg-[var(--bg-primary)] flex items-center justify-center">
        <div className="text-center p-8" data-testid="gallery-empty">
          <p className="text-4xl mb-4">📜</p>
          <p className="text-sm text-[var(--text-secondary)] mb-2">
            No mottos shared yet.
          </p>
          <p className="text-xs text-[var(--text-tertiary)] mb-4">
            Play a game and share your motto with the community!
          </p>
          <div className="flex justify-center gap-3 mb-6" data-testid="gallery-seals-preview">
            {ARCHETYPE_IDS.map(id => {
              const arch = getArchetype(id);
              return <ChineseSeal key={id} character={arch.seal} color={arch.auraColor} size={36} />;
            })}
          </div>
          <button
            onClick={onBack}
            className="px-6 py-2.5 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] cursor-pointer hover:bg-[var(--bg-tertiary)]"
            data-testid="gallery-play-cta"
          >
            ← Start a Game
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--bg-primary)]">
      {/* Header */}
      <div className="border-b border-[var(--border-subtle)] px-4 py-3 flex items-center">
        <button
          onClick={onBack}
          className="text-sm text-[var(--text-secondary)] cursor-pointer hover:text-[var(--text-primary)]"
          data-testid="gallery-back"
        >
          ← Back
        </button>
        <h1 className="flex-1 text-center text-sm font-medium text-[var(--text-primary)]">
          📜 Motto Gallery
        </h1>
        <div className="w-12" /> {/* Spacer for centering */}
      </div>

      {/* Filter bar */}
      <div className="px-4 py-3 border-b border-[var(--border-subtle)]" data-testid="gallery-filters">
        {/* Archetype filter tabs */}
        <div className="flex gap-1 overflow-x-auto mb-3" role="radiogroup" aria-label="Filter by archetype">
          {archetypeTabs.map(tab => (
            <button
              key={tab.id}
              onClick={() => setArchetypeFilter(tab.id)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs whitespace-nowrap cursor-pointer transition-colors"
              style={{
                background: archetypeFilter === tab.id ? `${tab.color}20` : "transparent",
                color: archetypeFilter === tab.id ? tab.color : "var(--text-tertiary)",
                border: archetypeFilter === tab.id ? `1px solid ${tab.color}40` : "1px solid transparent",
              }}
              role="radio"
              aria-checked={archetypeFilter === tab.id}
              data-testid={`filter-${tab.id}`}
            >
              {"seal" in tab && <ChineseSeal character={tab.seal!} color={tab.color} size={14} />}
              {tab.label}
            </button>
          ))}
        </div>

        {/* Sort pills + search */}
        <div className="flex items-center gap-3">
          <div className="flex gap-1" role="radiogroup" aria-label="Sort mottos">
            {SORT_OPTIONS.map(opt => (
              <button
                key={opt.value}
                onClick={() => setSortBy(opt.value)}
                className="px-3 py-1 rounded-full text-xs cursor-pointer transition-colors"
                style={{
                  background: sortBy === opt.value ? "var(--bg-tertiary)" : "transparent",
                  color: sortBy === opt.value ? "var(--text-primary)" : "var(--text-tertiary)",
                }}
                role="radio"
                aria-checked={sortBy === opt.value}
                data-testid={`sort-${opt.value}`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <input
            type="text"
            placeholder="Search mottos..."
            value={searchInput}
            onChange={e => setSearchInput(e.target.value)}
            className="flex-1 px-3 py-1.5 rounded-lg text-xs bg-[var(--bg-tertiary)] text-[var(--text-primary)] border border-[var(--border-subtle)] outline-none"
            data-testid="gallery-search"
          />
        </div>
      </div>

      {/* Content area */}
      <div className="p-4">
        {/* Loading skeleton */}
        {isLoading && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4" data-testid="gallery-skeleton">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="h-32 rounded-lg bg-[var(--bg-tertiary)] animate-pulse"
                style={{ animationDelay: `${i * 100}ms` }}
              />
            ))}
          </div>
        )}

        {/* Motto grid */}
        {!isLoading && (
          <>
            {/* Search no results */}
            {mottos.length === 0 && debouncedSearch && (
              <div className="text-center py-8" data-testid="gallery-no-results">
                <p className="text-sm text-[var(--text-tertiary)]">
                  No mottos match "{debouncedSearch}"
                </p>
              </div>
            )}

            {/* Card grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4" data-testid="gallery-grid">
              {mottos.map(motto => (
                <MottoCard
                  key={motto.id}
                  motto={motto}
                  onLike={likeMotto}
                  onImport={handleImport}
                  onFlag={handleFlagClick}
                />
              ))}
            </div>

            {/* Total count */}
            {mottos.length > 0 && (
              <p className="text-center text-[10px] text-[var(--text-tertiary)] mt-4" data-testid="gallery-count">
                {total} motto{total !== 1 ? "s" : ""} shared
              </p>
            )}

            {/* Load more */}
            {hasMore && (
              <div className="text-center mt-4">
                <button
                  onClick={loadMore}
                  disabled={isLoadingMore}
                  className="px-6 py-2 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] cursor-pointer hover:bg-[var(--bg-tertiary)] disabled:opacity-50"
                  data-testid="gallery-load-more"
                >
                  {isLoadingMore ? "Loading..." : "Load More"}
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Flag confirmation dialog */}
      <FlagConfirmDialog
        isOpen={flagTarget !== null}
        onConfirm={handleFlagConfirm}
        onCancel={handleFlagCancel}
      />
    </div>
  );
}
