/**
 * Gallery types — API request/response shapes for Phase 13 Motto Gallery.
 *
 * These types define the contract between client and server for:
 * - Motto submission (POST /api/gallery)
 * - Gallery listing with filters (GET /api/gallery)
 * - Like/flag/import actions (POST /api/gallery/:id/like, flag, import)
 */

import type { ArchetypeId } from "../archetypes";

// === Gallery Motto ===

export interface GalleryMotto {
  id: string;
  motto: string;
  archetypeId: ArchetypeId;
  displayName: string;
  createdAt: number;
  likes: number;
  imports: number;
  flags: number;
  /** Whether this motto belongs to the current client */
  isOwn: boolean;
  /** Whether the current client has liked this motto */
  isLiked: boolean;
  /** Whether the current client has flagged this motto */
  isFlagged: boolean;
  /** Whether this motto is hidden by moderation */
  isHidden: boolean;
}

// === Submission ===

export interface MottoSubmission {
  motto: string;
  archetypeId: ArchetypeId;
  displayName?: string;
}

// === Gallery Listing ===

export type GallerySortBy = "popular" | "hot" | "newest";

export interface GalleryFilters {
  archetype?: ArchetypeId | "all";
  sort?: GallerySortBy;
  search?: string;
  page?: number;
  limit?: number;
}

export interface GalleryResponse {
  mottos: GalleryMotto[];
  total: number;
  page: number;
  hasMore: boolean;
}

// === Constants ===

export const GALLERY_API = "/api/gallery";
export const GALLERY_PAGE_SIZE = 12;
export const MOTTO_MAX_CHARS = 80;

/** localStorage key for anonymous client ID */
export const CLIENT_ID_KEY = "xiangqi-clash-client-id";

/** Sort options for gallery listing */
export const SORT_OPTIONS: { value: GallerySortBy; label: string }[] = [
  { value: "popular", label: "Popular" },
  { value: "hot", label: "Hot" },
  { value: "newest", label: "Newest" },
];
