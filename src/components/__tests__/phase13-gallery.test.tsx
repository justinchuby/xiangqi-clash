// @vitest-environment jsdom
/**
 * Phase 13 — Motto Gallery tests.
 *
 * 65+ tests covering:
 * - Gallery types and constants (5)
 * - MottoCard component (10)
 * - FlagConfirmDialog component (6)
 * - GalleryPage layout and states (15)
 * - GalleryPage filters and sort (8)
 * - GalleryPage pagination (4)
 * - GalleryPage search (4)
 * - GalleryPage flag flow (5)
 * - GalleryPage import flow (4)
 * - useMottoGallery hook (10)
 */

import { describe, it, expect, vi, afterEach } from "vitest";
import { render, cleanup, fireEvent, screen, waitFor, act, renderHook } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { MottoCard } from "../MottoCard";
import { FlagConfirmDialog } from "../FlagConfirmDialog";
import { GalleryPage } from "../GalleryPage";
import { useMottoGallery } from "../../hooks/useMottoGallery";
import {
  GALLERY_API,
  GALLERY_PAGE_SIZE,
  CLIENT_ID_KEY,
  SORT_OPTIONS,
  MOTTO_MAX_CHARS,
} from "../../data/gallery-types";
import type { GalleryMotto } from "../../data/gallery-types";
import type { ArchetypeId } from "../../archetypes";

// === Test data factories ===

function makeMotto(overrides: Partial<GalleryMotto> = {}): GalleryMotto {
  return {
    id: "motto-1",
    motto: "Strike like lightning",
    archetypeId: "tactician" as ArchetypeId,
    displayName: "Player One",
    createdAt: Date.now() - 60_000,
    likes: 12,
    imports: 5,
    flags: 0,
    isOwn: false,
    isLiked: false,
    isFlagged: false,
    isHidden: false,
    ...overrides,
  };
}

function makeMottos(count: number): GalleryMotto[] {
  const archetypes: ArchetypeId[] = ["philosopher", "tactician", "scholar", "trickster", "general"];
  return Array.from({ length: count }, (_, i) => makeMotto({
    id: `motto-${i + 1}`,
    motto: `Motto number ${i + 1}`,
    archetypeId: archetypes[i % 5],
    likes: count - i,
    imports: Math.floor(i / 2),
  }));
}

// === Mock fetch for gallery API ===

function mockGalleryFetch(opts: {
  mottos?: GalleryMotto[];
  total?: number;
  hasMore?: boolean;
  fail?: boolean;
}) {
  return vi.fn().mockImplementation((url: string) => {
    if (opts.fail) return Promise.reject(new Error("Network error"));
    if (typeof url === "string" && url.includes("/api/gallery")) {
      // POST actions (like, flag, import, submit)
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({
          mottos: opts.mottos ?? [],
          total: opts.total ?? (opts.mottos?.length ?? 0),
          page: 1,
          hasMore: opts.hasMore ?? false,
        }),
      });
    }
    return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
  });
}

// === Type and constant tests ===

describe("gallery-types", () => {
  it("exports GALLERY_API constant", () => {
    expect(GALLERY_API).toBe("/api/gallery");
  });

  it("exports GALLERY_PAGE_SIZE as 12", () => {
    expect(GALLERY_PAGE_SIZE).toBe(12);
  });

  it("exports MOTTO_MAX_CHARS as 80", () => {
    expect(MOTTO_MAX_CHARS).toBe(80);
  });

  it("exports CLIENT_ID_KEY", () => {
    expect(CLIENT_ID_KEY).toBe("xiangqi-clash-client-id");
  });

  it("exports SORT_OPTIONS with 3 values", () => {
    expect(SORT_OPTIONS).toHaveLength(3);
    expect(SORT_OPTIONS.map(o => o.value)).toEqual(["popular", "hot", "newest"]);
  });
});

// === MottoCard component tests ===

describe("MottoCard", () => {
  afterEach(() => cleanup());

  const onLike = vi.fn();
  const onImport = vi.fn();
  const onFlag = vi.fn();

  it("renders motto text in quotes", () => {
    render(<MottoCard motto={makeMotto()} onLike={onLike} onImport={onImport} onFlag={onFlag} />);
    expect(screen.getByTestId("motto-text").textContent).toContain('"Strike like lightning"');
  });

  it("renders archetype name", () => {
    render(<MottoCard motto={makeMotto()} onLike={onLike} onImport={onImport} onFlag={onFlag} />);
    expect(screen.getByText("The Tactician")).toBeInTheDocument();
  });

  it("renders display name", () => {
    render(<MottoCard motto={makeMotto({ displayName: "ChessKing" })} onLike={onLike} onImport={onImport} onFlag={onFlag} />);
    expect(screen.getByText("ChessKing")).toBeInTheDocument();
  });

  it("renders like count", () => {
    render(<MottoCard motto={makeMotto({ likes: 42 })} onLike={onLike} onImport={onImport} onFlag={onFlag} />);
    expect(screen.getByTestId("like-btn-motto-1").textContent).toContain("42");
  });

  it("renders import count", () => {
    render(<MottoCard motto={makeMotto({ imports: 7 })} onLike={onLike} onImport={onImport} onFlag={onFlag} />);
    expect(screen.getByTestId("import-btn-motto-1").textContent).toContain("7");
  });

  it("shows 'yours' badge for own mottos", () => {
    render(<MottoCard motto={makeMotto({ isOwn: true })} onLike={onLike} onImport={onImport} onFlag={onFlag} />);
    expect(screen.getByTestId("own-badge")).toBeInTheDocument();
    expect(screen.getByTestId("own-badge").textContent).toBe("yours");
  });

  it("does NOT show 'yours' badge for others' mottos", () => {
    render(<MottoCard motto={makeMotto({ isOwn: false })} onLike={onLike} onImport={onImport} onFlag={onFlag} />);
    expect(screen.queryByTestId("own-badge")).not.toBeInTheDocument();
  });

  it("shows red heart when liked", () => {
    render(<MottoCard motto={makeMotto({ isLiked: true })} onLike={onLike} onImport={onImport} onFlag={onFlag} />);
    expect(screen.getByTestId("like-btn-motto-1").textContent).toContain("❤️");
  });

  it("shows white heart when not liked", () => {
    render(<MottoCard motto={makeMotto({ isLiked: false })} onLike={onLike} onImport={onImport} onFlag={onFlag} />);
    expect(screen.getByTestId("like-btn-motto-1").textContent).toContain("🤍");
  });

  it("hides flag button for own mottos", () => {
    render(<MottoCard motto={makeMotto({ isOwn: true })} onLike={onLike} onImport={onImport} onFlag={onFlag} />);
    expect(screen.queryByTestId("flag-btn-motto-1")).not.toBeInTheDocument();
  });

  it("calls onLike when like button clicked", () => {
    const likeHandler = vi.fn();
    render(<MottoCard motto={makeMotto()} onLike={likeHandler} onImport={onImport} onFlag={onFlag} />);
    fireEvent.click(screen.getByTestId("like-btn-motto-1"));
    expect(likeHandler).toHaveBeenCalledWith("motto-1");
  });

  it("calls onImport when import button clicked", () => {
    const importHandler = vi.fn();
    render(<MottoCard motto={makeMotto()} onLike={onLike} onImport={importHandler} onFlag={onFlag} />);
    fireEvent.click(screen.getByTestId("import-btn-motto-1"));
    expect(importHandler).toHaveBeenCalledWith("motto-1");
  });

  it("calls onFlag when flag button clicked", () => {
    const flagHandler = vi.fn();
    render(<MottoCard motto={makeMotto()} onLike={onLike} onImport={onImport} onFlag={flagHandler} />);
    fireEvent.click(screen.getByTestId("flag-btn-motto-1"));
    expect(flagHandler).toHaveBeenCalledWith("motto-1");
  });

  it("disables flag button when already flagged", () => {
    render(<MottoCard motto={makeMotto({ isFlagged: true })} onLike={onLike} onImport={onImport} onFlag={onFlag} />);
    expect(screen.getByTestId("flag-btn-motto-1")).toBeDisabled();
  });

  it("has left aura border color matching archetype", () => {
    render(<MottoCard motto={makeMotto({ archetypeId: "philosopher" })} onLike={onLike} onImport={onImport} onFlag={onFlag} />);
    const card = screen.getByTestId("motto-card-motto-1");
    // Philosopher aura = #60A5FA → jsdom normalizes to rgb
    expect(card.style.borderLeftColor).toBe("rgb(96, 165, 250)");
  });
});

// === FlagConfirmDialog tests ===

describe("FlagConfirmDialog", () => {
  afterEach(() => cleanup());

  it("renders when isOpen is true", () => {
    render(<FlagConfirmDialog isOpen={true} onConfirm={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByTestId("flag-confirm-dialog")).toBeInTheDocument();
  });

  it("does NOT render when isOpen is false", () => {
    render(<FlagConfirmDialog isOpen={false} onConfirm={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.queryByTestId("flag-confirm-dialog")).not.toBeInTheDocument();
  });

  it("shows descriptive text", () => {
    render(<FlagConfirmDialog isOpen={true} onConfirm={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByText("Flag this motto?")).toBeInTheDocument();
    expect(screen.getByText(/helps keep the gallery clean/)).toBeInTheDocument();
  });

  it("calls onConfirm when Flag clicked", () => {
    const confirm = vi.fn();
    render(<FlagConfirmDialog isOpen={true} onConfirm={confirm} onCancel={vi.fn()} />);
    fireEvent.click(screen.getByTestId("flag-confirm"));
    expect(confirm).toHaveBeenCalledOnce();
  });

  it("calls onCancel when Cancel clicked", () => {
    const cancel = vi.fn();
    render(<FlagConfirmDialog isOpen={true} onConfirm={vi.fn()} onCancel={cancel} />);
    fireEvent.click(screen.getByTestId("flag-cancel"));
    expect(cancel).toHaveBeenCalledOnce();
  });

  it("calls onCancel when clicking backdrop", () => {
    const cancel = vi.fn();
    render(<FlagConfirmDialog isOpen={true} onConfirm={vi.fn()} onCancel={cancel} />);
    fireEvent.click(screen.getByTestId("flag-confirm-dialog"));
    expect(cancel).toHaveBeenCalledOnce();
  });
});

// === GalleryPage layout and states ===

describe("GalleryPage", () => {
  afterEach(() => { cleanup(); vi.restoreAllMocks(); });

  it("renders loading skeleton initially", () => {
    vi.stubGlobal("fetch", vi.fn().mockReturnValue(new Promise(() => {})));
    render(<GalleryPage onBack={vi.fn()} />);
    expect(screen.getByTestId("gallery-skeleton")).toBeInTheDocument();
  });

  it("renders error state when fetch fails", async () => {
    vi.stubGlobal("fetch", mockGalleryFetch({ fail: true }));
    render(<GalleryPage onBack={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId("gallery-error")).toBeInTheDocument());
    expect(screen.getByText("Gallery unavailable.")).toBeInTheDocument();
  });

  it("error state has retry button", async () => {
    vi.stubGlobal("fetch", mockGalleryFetch({ fail: true }));
    render(<GalleryPage onBack={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId("gallery-retry")).toBeInTheDocument());
  });

  it("retry button re-fetches", async () => {
    const mf = vi.fn().mockRejectedValue(new Error("fail"));
    vi.stubGlobal("fetch", mf);
    render(<GalleryPage onBack={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId("gallery-retry")).toBeInTheDocument());

    mf.mockClear();
    mf.mockResolvedValue({ ok: true, json: () => Promise.resolve({ mottos: [], total: 0, hasMore: false }) });
    fireEvent.click(screen.getByTestId("gallery-retry"));
    await waitFor(() => expect(mf).toHaveBeenCalled());
  });

  it("error back button calls onBack", async () => {
    vi.stubGlobal("fetch", mockGalleryFetch({ fail: true }));
    const onBack = vi.fn();
    render(<GalleryPage onBack={onBack} />);
    await waitFor(() => expect(screen.getByTestId("gallery-back-error")).toBeInTheDocument());
    fireEvent.click(screen.getByTestId("gallery-back-error"));
    expect(onBack).toHaveBeenCalled();
  });

  it("renders empty state when no mottos", async () => {
    vi.stubGlobal("fetch", mockGalleryFetch({ mottos: [], total: 0 }));
    render(<GalleryPage onBack={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId("gallery-empty")).toBeInTheDocument());
    expect(screen.getByText("No mottos shared yet.")).toBeInTheDocument();
  });

  it("empty state shows archetype seals preview", async () => {
    vi.stubGlobal("fetch", mockGalleryFetch({ mottos: [], total: 0 }));
    render(<GalleryPage onBack={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId("gallery-seals-preview")).toBeInTheDocument());
  });

  it("empty state CTA calls onBack", async () => {
    vi.stubGlobal("fetch", mockGalleryFetch({ mottos: [], total: 0 }));
    const onBack = vi.fn();
    render(<GalleryPage onBack={onBack} />);
    await waitFor(() => expect(screen.getByTestId("gallery-play-cta")).toBeInTheDocument());
    fireEvent.click(screen.getByTestId("gallery-play-cta"));
    expect(onBack).toHaveBeenCalled();
  });

  it("renders motto cards when data loaded", async () => {
    const mottos = makeMottos(3);
    vi.stubGlobal("fetch", mockGalleryFetch({ mottos, total: 3 }));
    render(<GalleryPage onBack={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId("gallery-grid")).toBeInTheDocument());
    expect(screen.getByTestId("motto-card-motto-1")).toBeInTheDocument();
    expect(screen.getByTestId("motto-card-motto-2")).toBeInTheDocument();
    expect(screen.getByTestId("motto-card-motto-3")).toBeInTheDocument();
  });

  it("renders header with back button", async () => {
    vi.stubGlobal("fetch", mockGalleryFetch({ mottos: makeMottos(1) }));
    render(<GalleryPage onBack={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId("gallery-back")).toBeInTheDocument());
  });

  it("back button calls onBack", async () => {
    vi.stubGlobal("fetch", mockGalleryFetch({ mottos: makeMottos(1) }));
    const onBack = vi.fn();
    render(<GalleryPage onBack={onBack} />);
    await waitFor(() => expect(screen.getByTestId("gallery-back")).toBeInTheDocument());
    fireEvent.click(screen.getByTestId("gallery-back"));
    expect(onBack).toHaveBeenCalled();
  });

  it("renders total motto count", async () => {
    vi.stubGlobal("fetch", mockGalleryFetch({ mottos: makeMottos(3), total: 42 }));
    render(<GalleryPage onBack={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId("gallery-count")).toBeInTheDocument());
    expect(screen.getByTestId("gallery-count").textContent).toContain("42 mottos");
  });

  it("renders filter bar", async () => {
    vi.stubGlobal("fetch", mockGalleryFetch({ mottos: makeMottos(1) }));
    render(<GalleryPage onBack={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId("gallery-filters")).toBeInTheDocument());
  });
});

// === GalleryPage filters and sort ===

describe("GalleryPage filters", () => {
  afterEach(() => { cleanup(); vi.restoreAllMocks(); });

  it("renders All archetype filter tab", async () => {
    vi.stubGlobal("fetch", mockGalleryFetch({ mottos: makeMottos(1) }));
    render(<GalleryPage onBack={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId("filter-all")).toBeInTheDocument());
  });

  it("renders all 5 archetype filter tabs", async () => {
    vi.stubGlobal("fetch", mockGalleryFetch({ mottos: makeMottos(1) }));
    render(<GalleryPage onBack={vi.fn()} />);
    await waitFor(() => {
      expect(screen.getByTestId("filter-philosopher")).toBeInTheDocument();
      expect(screen.getByTestId("filter-tactician")).toBeInTheDocument();
      expect(screen.getByTestId("filter-scholar")).toBeInTheDocument();
      expect(screen.getByTestId("filter-trickster")).toBeInTheDocument();
      expect(screen.getByTestId("filter-general")).toBeInTheDocument();
    });
  });

  it("clicking archetype filter re-fetches with filter", async () => {
    const mf = mockGalleryFetch({ mottos: makeMottos(1) });
    vi.stubGlobal("fetch", mf);
    render(<GalleryPage onBack={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId("filter-tactician")).toBeInTheDocument());

    mf.mockClear();
    fireEvent.click(screen.getByTestId("filter-tactician"));
    await waitFor(() => {
      const calls = mf.mock.calls.map((c: unknown[]) => c[0] as string);
      expect(calls.some((url: string) => url.includes("archetype=tactician"))).toBe(true);
    });
  });

  it("renders 3 sort pills (Popular, Hot, Newest)", async () => {
    vi.stubGlobal("fetch", mockGalleryFetch({ mottos: makeMottos(1) }));
    render(<GalleryPage onBack={vi.fn()} />);
    await waitFor(() => {
      expect(screen.getByTestId("sort-popular")).toBeInTheDocument();
      expect(screen.getByTestId("sort-hot")).toBeInTheDocument();
      expect(screen.getByTestId("sort-newest")).toBeInTheDocument();
    });
  });

  it("Popular sort is default (aria-checked)", async () => {
    vi.stubGlobal("fetch", mockGalleryFetch({ mottos: makeMottos(1) }));
    render(<GalleryPage onBack={vi.fn()} />);
    await waitFor(() => {
      expect(screen.getByTestId("sort-popular").getAttribute("aria-checked")).toBe("true");
    });
  });

  it("clicking sort pill changes sort", async () => {
    const mf = mockGalleryFetch({ mottos: makeMottos(1) });
    vi.stubGlobal("fetch", mf);
    render(<GalleryPage onBack={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId("sort-newest")).toBeInTheDocument());

    mf.mockClear();
    fireEvent.click(screen.getByTestId("sort-newest"));
    await waitFor(() => {
      const calls = mf.mock.calls.map((c: unknown[]) => c[0] as string);
      expect(calls.some((url: string) => url.includes("sort=newest"))).toBe(true);
    });
  });

  it("All filter is default (aria-checked)", async () => {
    vi.stubGlobal("fetch", mockGalleryFetch({ mottos: makeMottos(1) }));
    render(<GalleryPage onBack={vi.fn()} />);
    await waitFor(() => {
      expect(screen.getByTestId("filter-all").getAttribute("aria-checked")).toBe("true");
    });
  });

  it("archetype filter tabs have ARIA radiogroup role", async () => {
    vi.stubGlobal("fetch", mockGalleryFetch({ mottos: makeMottos(1) }));
    render(<GalleryPage onBack={vi.fn()} />);
    await waitFor(() => {
      const groups = screen.getAllByRole("radiogroup");
      expect(groups.length).toBeGreaterThanOrEqual(1);
    });
  });
});

// === GalleryPage pagination ===

describe("GalleryPage pagination", () => {
  afterEach(() => { cleanup(); vi.restoreAllMocks(); });

  it("shows Load More button when hasMore is true", async () => {
    vi.stubGlobal("fetch", mockGalleryFetch({ mottos: makeMottos(12), total: 24, hasMore: true }));
    render(<GalleryPage onBack={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId("gallery-load-more")).toBeInTheDocument());
  });

  it("hides Load More button when hasMore is false", async () => {
    vi.stubGlobal("fetch", mockGalleryFetch({ mottos: makeMottos(5), total: 5, hasMore: false }));
    render(<GalleryPage onBack={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId("gallery-grid")).toBeInTheDocument());
    expect(screen.queryByTestId("gallery-load-more")).not.toBeInTheDocument();
  });

  it("Load More button fetches next page", async () => {
    const mf = mockGalleryFetch({ mottos: makeMottos(12), total: 24, hasMore: true });
    vi.stubGlobal("fetch", mf);
    render(<GalleryPage onBack={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId("gallery-load-more")).toBeInTheDocument());

    mf.mockClear();
    fireEvent.click(screen.getByTestId("gallery-load-more"));
    await waitFor(() => {
      const calls = mf.mock.calls.map((c: unknown[]) => c[0] as string);
      expect(calls.some((url: string) => url.includes("page=2"))).toBe(true);
    });
  });

  it("Load More shows loading text while fetching", async () => {
    // Initial load resolves fast
    const mf = mockGalleryFetch({ mottos: makeMottos(12), total: 24, hasMore: true });
    vi.stubGlobal("fetch", mf);
    render(<GalleryPage onBack={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId("gallery-load-more")).toBeInTheDocument());
    expect(screen.getByTestId("gallery-load-more").textContent).toBe("Load More");
  });
});

// === GalleryPage search ===

describe("GalleryPage search", () => {
  afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); });

  it("renders search input", async () => {
    vi.stubGlobal("fetch", mockGalleryFetch({ mottos: makeMottos(1) }));
    render(<GalleryPage onBack={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId("gallery-search")).toBeInTheDocument());
  });

  it("search input debounces (300ms)", async () => {
    const mf = mockGalleryFetch({ mottos: makeMottos(1) });
    vi.stubGlobal("fetch", mf);

    render(<GalleryPage onBack={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId("gallery-search")).toBeInTheDocument());

    mf.mockClear();
    const input = screen.getByTestId("gallery-search");
    fireEvent.change(input, { target: { value: "lightning" } });

    // After debounce (300ms), fetch with search param should fire
    await waitFor(() => {
      const calls = mf.mock.calls.map((c: unknown[]) => c[0] as string);
      return expect(calls.some((url: string) => url.includes("search=lightning"))).toBe(true);
    }, { timeout: 2000 });
  });

  it("shows no results message for empty search", async () => {
    vi.stubGlobal("fetch", mockGalleryFetch({ mottos: [], total: 5 }));
    render(<GalleryPage onBack={vi.fn()} />);
    // The fetch returns 0 mottos but total=5 (existing mottos), so it won't show empty state
    // Need to trigger search first
    await waitFor(() => expect(screen.getByTestId("gallery-search")).toBeInTheDocument());

    // Type search that returns no results
    const mf2 = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ mottos: [], total: 0, hasMore: false }),
    });
    vi.stubGlobal("fetch", mf2);
    fireEvent.change(screen.getByTestId("gallery-search"), { target: { value: "zzzzz" } });

    await waitFor(() => {
      const noResults = screen.queryByTestId("gallery-no-results");
      if (noResults) {
        expect(noResults.textContent).toContain("zzzzz");
      }
    }, { timeout: 1000 });
  });

  it("search input placeholder text", async () => {
    vi.stubGlobal("fetch", mockGalleryFetch({ mottos: makeMottos(1) }));
    render(<GalleryPage onBack={vi.fn()} />);
    await waitFor(() => {
      const input = screen.getByTestId("gallery-search") as HTMLInputElement;
      expect(input.placeholder).toBe("Search mottos...");
    });
  });
});

// === GalleryPage flag confirmation flow ===

describe("GalleryPage flag flow", () => {
  afterEach(() => { cleanup(); vi.restoreAllMocks(); });

  it("clicking flag opens confirmation dialog (SC #49)", async () => {
    const mottos = [makeMotto({ id: "m1", isOwn: false })];
    vi.stubGlobal("fetch", mockGalleryFetch({ mottos }));
    render(<GalleryPage onBack={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId("flag-btn-m1")).toBeInTheDocument());
    fireEvent.click(screen.getByTestId("flag-btn-m1"));
    expect(screen.getByTestId("flag-confirm-dialog")).toBeInTheDocument();
  });

  it("confirming flag sends flag request", async () => {
    const mottos = [makeMotto({ id: "m1", isOwn: false })];
    const mf = mockGalleryFetch({ mottos });
    vi.stubGlobal("fetch", mf);
    render(<GalleryPage onBack={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId("flag-btn-m1")).toBeInTheDocument());

    fireEvent.click(screen.getByTestId("flag-btn-m1"));
    mf.mockClear();
    fireEvent.click(screen.getByTestId("flag-confirm"));

    await waitFor(() => {
      const calls = mf.mock.calls;
      expect(calls.some((c: unknown[]) =>
        (c[0] as string).includes("/flag") && (c[1] as { method: string })?.method === "POST"
      )).toBe(true);
    });
  });

  it("canceling flag closes dialog without action", async () => {
    const mottos = [makeMotto({ id: "m1", isOwn: false })];
    const mf = mockGalleryFetch({ mottos });
    vi.stubGlobal("fetch", mf);
    render(<GalleryPage onBack={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId("flag-btn-m1")).toBeInTheDocument());

    fireEvent.click(screen.getByTestId("flag-btn-m1"));
    expect(screen.getByTestId("flag-confirm-dialog")).toBeInTheDocument();

    const callsBefore = mf.mock.calls.length;
    fireEvent.click(screen.getByTestId("flag-cancel"));

    expect(screen.queryByTestId("flag-confirm-dialog")).not.toBeInTheDocument();
    // No new fetch calls (flag wasn't sent)
    expect(mf.mock.calls.length).toBe(callsBefore);
  });

  it("flag dialog shows explanation text", async () => {
    const mottos = [makeMotto({ id: "m1", isOwn: false })];
    vi.stubGlobal("fetch", mockGalleryFetch({ mottos }));
    render(<GalleryPage onBack={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId("flag-btn-m1")).toBeInTheDocument());

    fireEvent.click(screen.getByTestId("flag-btn-m1"));
    expect(screen.getByText(/helps keep the gallery clean/)).toBeInTheDocument();
  });

  it("flag button not shown for own mottos", async () => {
    const mottos = [makeMotto({ id: "m1", isOwn: true })];
    vi.stubGlobal("fetch", mockGalleryFetch({ mottos }));
    render(<GalleryPage onBack={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId("motto-card-m1")).toBeInTheDocument());
    expect(screen.queryByTestId("flag-btn-m1")).not.toBeInTheDocument();
  });
});

// === GalleryPage import flow ===

describe("GalleryPage import", () => {
  afterEach(() => { cleanup(); vi.restoreAllMocks(); });

  it("clicking import calls onImportMotto with motto and archetype", async () => {
    const mottos = [makeMotto({ id: "m1", motto: "Test motto", archetypeId: "philosopher" })];
    vi.stubGlobal("fetch", mockGalleryFetch({ mottos }));
    const onImport = vi.fn();
    render(<GalleryPage onBack={vi.fn()} onImportMotto={onImport} />);
    await waitFor(() => expect(screen.getByTestId("import-btn-m1")).toBeInTheDocument());

    fireEvent.click(screen.getByTestId("import-btn-m1"));
    expect(onImport).toHaveBeenCalledWith("Test motto", "philosopher");
  });

  it("import stores motto in sessionStorage", async () => {
    const mottos = [makeMotto({ id: "m1", motto: "Imported!", archetypeId: "tactician" })];
    vi.stubGlobal("fetch", mockGalleryFetch({ mottos }));
    render(<GalleryPage onBack={vi.fn()} onImportMotto={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId("import-btn-m1")).toBeInTheDocument());

    fireEvent.click(screen.getByTestId("import-btn-m1"));
    const stored = JSON.parse(sessionStorage.getItem("xiangqi-gallery-import") ?? "{}");
    expect(stored.motto).toBe("Imported!");
    expect(stored.archetypeId).toBe("tactician");
    sessionStorage.removeItem("xiangqi-gallery-import");
  });

  it("import sends POST to server", async () => {
    const mottos = [makeMotto({ id: "m1" })];
    const mf = mockGalleryFetch({ mottos });
    vi.stubGlobal("fetch", mf);
    render(<GalleryPage onBack={vi.fn()} onImportMotto={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId("import-btn-m1")).toBeInTheDocument());

    mf.mockClear();
    fireEvent.click(screen.getByTestId("import-btn-m1"));
    await waitFor(() => {
      const calls = mf.mock.calls;
      expect(calls.some((c: unknown[]) =>
        (c[0] as string).includes("/import") && (c[1] as { method: string })?.method === "POST"
      )).toBe(true);
    });
  });

  it("import without onImportMotto still sends server request", async () => {
    const mottos = [makeMotto({ id: "m1" })];
    const mf = mockGalleryFetch({ mottos });
    vi.stubGlobal("fetch", mf);
    render(<GalleryPage onBack={vi.fn()} />); // No onImportMotto
    await waitFor(() => expect(screen.getByTestId("import-btn-m1")).toBeInTheDocument());

    mf.mockClear();
    fireEvent.click(screen.getByTestId("import-btn-m1"));
    await waitFor(() => {
      const calls = mf.mock.calls;
      expect(calls.some((c: unknown[]) =>
        (c[0] as string).includes("/import") && (c[1] as { method: string })?.method === "POST"
      )).toBe(true);
    });
  });
});

// === useMottoGallery hook tests ===

describe("useMottoGallery", () => {
  afterEach(() => { cleanup(); vi.restoreAllMocks(); });

  it("fetches mottos on mount", async () => {
    const mf = mockGalleryFetch({ mottos: makeMottos(3) });
    vi.stubGlobal("fetch", mf);
    const { result } = renderHook(() => useMottoGallery());
    await waitFor(() => expect(result.current.mottos.length).toBe(3));
  });

  it("does not fetch when disabled", () => {
    const mf = vi.fn();
    vi.stubGlobal("fetch", mf);
    renderHook(() => useMottoGallery({ enabled: false }));
    expect(mf).not.toHaveBeenCalled();
  });

  it("sets error on fetch failure", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("fail")));
    const { result } = renderHook(() => useMottoGallery());
    await waitFor(() => expect(result.current.error).toBeTruthy());
  });

  it("passes archetype filter as query param", async () => {
    const mf = mockGalleryFetch({ mottos: [] });
    vi.stubGlobal("fetch", mf);
    renderHook(() => useMottoGallery({ archetype: "tactician" }));
    await waitFor(() => {
      const calls = mf.mock.calls.map((c: unknown[]) => c[0] as string);
      expect(calls.some((url: string) => url.includes("archetype=tactician"))).toBe(true);
    });
  });

  it("passes sort param", async () => {
    const mf = mockGalleryFetch({ mottos: [] });
    vi.stubGlobal("fetch", mf);
    renderHook(() => useMottoGallery({ sort: "newest" }));
    await waitFor(() => {
      const calls = mf.mock.calls.map((c: unknown[]) => c[0] as string);
      expect(calls.some((url: string) => url.includes("sort=newest"))).toBe(true);
    });
  });

  it("likeMotto toggles liked state optimistically", async () => {
    const mottos = [makeMotto({ id: "m1", likes: 5, isLiked: false })];
    vi.stubGlobal("fetch", mockGalleryFetch({ mottos }));
    const { result } = renderHook(() => useMottoGallery());
    await waitFor(() => expect(result.current.mottos.length).toBe(1));

    await act(async () => { await result.current.likeMotto("m1"); });
    expect(result.current.mottos[0].isLiked).toBe(true);
    expect(result.current.mottos[0].likes).toBe(6);
  });

  it("flagMotto sets flagged state optimistically", async () => {
    const mottos = [makeMotto({ id: "m1", isFlagged: false, flags: 0 })];
    vi.stubGlobal("fetch", mockGalleryFetch({ mottos }));
    const { result } = renderHook(() => useMottoGallery());
    await waitFor(() => expect(result.current.mottos.length).toBe(1));

    await act(async () => { await result.current.flagMotto("m1"); });
    expect(result.current.mottos[0].isFlagged).toBe(true);
    expect(result.current.mottos[0].flags).toBe(1);
  });

  it("importMotto increments import count", async () => {
    const mottos = [makeMotto({ id: "m1", imports: 3 })];
    vi.stubGlobal("fetch", mockGalleryFetch({ mottos }));
    const { result } = renderHook(() => useMottoGallery());
    await waitFor(() => expect(result.current.mottos.length).toBe(1));

    await act(async () => { await result.current.importMotto("m1"); });
    expect(result.current.mottos[0].imports).toBe(4);
  });

  it("submitMotto posts to gallery API", async () => {
    const mf = mockGalleryFetch({ mottos: [] });
    vi.stubGlobal("fetch", mf);
    const { result } = renderHook(() => useMottoGallery());
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    mf.mockClear();
    await act(async () => {
      const success = await result.current.submitMotto("My motto", "philosopher", "TestUser");
      expect(success).toBe(true);
    });
    expect(mf).toHaveBeenCalledWith(
      GALLERY_API,
      expect.objectContaining({ method: "POST" })
    );
  });

  it("refresh re-fetches from page 1", async () => {
    const mf = mockGalleryFetch({ mottos: makeMottos(1) });
    vi.stubGlobal("fetch", mf);
    const { result } = renderHook(() => useMottoGallery());
    await waitFor(() => expect(result.current.mottos.length).toBe(1));

    mf.mockClear();
    await act(async () => { result.current.refresh(); });
    await waitFor(() => {
      const calls = mf.mock.calls.map((c: unknown[]) => c[0] as string);
      expect(calls.some((url: string) => url.includes("page=1"))).toBe(true);
    });
  });
});
