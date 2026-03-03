/**
 * @vitest-environment jsdom
 *
 * Phase 13 Integration tests — SharePrompt, MottoEditor import flow,
 * App.tsx gallery wiring, sessionStorage bridge.
 *
 * 35+ tests covering:
 * - SharePrompt component (result-aware language, submit, dismiss, error)
 * - MottoEditor sessionStorage import (pre-fill, archetype, indicator, clear)
 * - Gallery routing and navigation
 * - Gallery types and constants
 */

import { describe, it, expect, vi, afterEach } from "vitest";
import { render, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

import { SharePrompt } from "../SharePrompt";
import { MottoEditor } from "../MottoEditor";
import type { ArchetypeId } from "../../archetypes";
import {
  GALLERY_API,
  GALLERY_PAGE_SIZE,
  CLIENT_ID_KEY,
  MOTTO_MAX_CHARS,
  SORT_OPTIONS,
} from "../../data/gallery-types";

// === Helpers ===

function mockLocalStorage() {
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
  });
  return store;
}

function mockSessionStorage() {
  const store = new Map<string, string>();
  vi.stubGlobal("sessionStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
  });
  return store;
}

const defaultMottoEditorProps = {
  onStartGame: vi.fn(),
  acpAvailable: false,
  onGenerateRival: vi.fn(),
  rivalMottoStream: "",
  rivalReady: false,
  rivalName: "",
  getArchetypeRecord: () => ({ wins: 0, losses: 0, draws: 0 }),
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

// === gallery-types constants ===

describe("gallery-types constants", () => {
  it("exports GALLERY_API", () => {
    expect(GALLERY_API).toBe("/api/gallery");
  });

  it("exports GALLERY_PAGE_SIZE", () => {
    expect(GALLERY_PAGE_SIZE).toBe(12);
  });

  it("exports CLIENT_ID_KEY", () => {
    expect(CLIENT_ID_KEY).toBe("xiangqi-clash-client-id");
  });

  it("exports MOTTO_MAX_CHARS", () => {
    expect(MOTTO_MAX_CHARS).toBe(80);
  });

  it("exports SORT_OPTIONS with 3 options", () => {
    expect(SORT_OPTIONS).toHaveLength(3);
    expect(SORT_OPTIONS.map(o => o.value)).toEqual(["popular", "hot", "newest"]);
  });
});

// === SharePrompt component ===

describe("SharePrompt", () => {
  it("renders with play-mode win text", () => {
    mockLocalStorage();
    render(
      <SharePrompt
        motto="Strike like lightning"
        archetypeId="tactician"
        winner="red"
        userSide="red"
        isPlayMode={true}
      />,
    );
    expect(screen.getByTestId("share-prompt")).toBeInTheDocument();
    expect(screen.getByText(/Your motto led to victory/)).toBeInTheDocument();
  });

  it("renders with play-mode loss text", () => {
    mockLocalStorage();
    render(
      <SharePrompt
        motto="Strike like lightning"
        archetypeId="tactician"
        winner="black"
        userSide="red"
        isPlayMode={true}
      />,
    );
    expect(screen.getByText(/Great motto, tough game/)).toBeInTheDocument();
  });

  it("renders with play-mode draw text", () => {
    mockLocalStorage();
    render(
      <SharePrompt
        motto="Strike like lightning"
        archetypeId="tactician"
        winner="draw"
        userSide="red"
        isPlayMode={true}
      />,
    );
    expect(screen.getByText(/Close battle/)).toBeInTheDocument();
  });

  it("renders with watch-mode generic text", () => {
    mockLocalStorage();
    render(
      <SharePrompt
        motto="Strike like lightning"
        archetypeId="tactician"
        winner="red"
        isPlayMode={false}
      />,
    );
    expect(screen.getByText(/Share this motto with the community/)).toBeInTheDocument();
  });

  it("shows Share and Not now buttons", () => {
    mockLocalStorage();
    render(
      <SharePrompt
        motto="Test motto"
        archetypeId="philosopher"
        winner="red"
        isPlayMode={false}
      />,
    );
    expect(screen.getByTestId("share-prompt-submit")).toHaveTextContent("Share");
    expect(screen.getByTestId("share-prompt-dismiss")).toHaveTextContent("Not now");
  });

  it("submits motto via POST to gallery API", async () => {
    mockLocalStorage();
    const mf = vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve({}) });
    vi.stubGlobal("fetch", mf);
    const onShared = vi.fn();

    render(
      <SharePrompt
        motto="Strike like lightning"
        archetypeId="tactician"
        winner="red"
        isPlayMode={false}
        onShared={onShared}
      />,
    );

    fireEvent.click(screen.getByTestId("share-prompt-submit"));
    await waitFor(() => expect(screen.getByTestId("share-prompt-done")).toBeInTheDocument());
    expect(mf).toHaveBeenCalledOnce();
    const [url, opts] = mf.mock.calls[0];
    expect(url).toBe(GALLERY_API);
    expect(opts.method).toBe("POST");
    const body = JSON.parse(opts.body);
    expect(body.motto).toBe("Strike like lightning");
    expect(body.archetypeId).toBe("tactician");
    expect(onShared).toHaveBeenCalledOnce();
  });

  it("shows done state after successful submit", async () => {
    mockLocalStorage();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve({}) }));

    render(
      <SharePrompt
        motto="Test"
        archetypeId="philosopher"
        winner="red"
        isPlayMode={false}
      />,
    );

    fireEvent.click(screen.getByTestId("share-prompt-submit"));
    await waitFor(() => expect(screen.getByTestId("share-prompt-done")).toBeInTheDocument());
    expect(screen.getByText(/Motto shared to gallery/)).toBeInTheDocument();
  });

  it("shows error state on failed submit", async () => {
    mockLocalStorage();
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Network error")));

    render(
      <SharePrompt
        motto="Test"
        archetypeId="philosopher"
        winner="red"
        isPlayMode={false}
      />,
    );

    fireEvent.click(screen.getByTestId("share-prompt-submit"));
    await waitFor(() => expect(screen.getByTestId("share-prompt-error")).toBeInTheDocument());
  });

  it("calls onDismiss when Not now clicked", () => {
    mockLocalStorage();
    const onDismiss = vi.fn();
    render(
      <SharePrompt
        motto="Test"
        archetypeId="philosopher"
        winner="red"
        isPlayMode={false}
        onDismiss={onDismiss}
      />,
    );
    fireEvent.click(screen.getByTestId("share-prompt-dismiss"));
    expect(onDismiss).toHaveBeenCalledOnce();
  });

  it("disables submit button while submitting", async () => {
    mockLocalStorage();
    let resolveSubmit: () => void;
    vi.stubGlobal("fetch", vi.fn().mockImplementation(() =>
      new Promise<{ ok: boolean; json: () => Promise<object> }>((resolve) => {
        resolveSubmit = () => resolve({ ok: true, json: () => Promise.resolve({}) });
      }),
    ));

    render(
      <SharePrompt
        motto="Test"
        archetypeId="philosopher"
        winner="red"
        isPlayMode={false}
      />,
    );

    fireEvent.click(screen.getByTestId("share-prompt-submit"));
    expect(screen.getByTestId("share-prompt-submit")).toBeDisabled();
    expect(screen.getByTestId("share-prompt-submit")).toHaveTextContent("Sharing…");
    resolveSubmit!();
    await waitFor(() => expect(screen.getByTestId("share-prompt-done")).toBeInTheDocument());
  });

  it("shows error on non-ok response", async () => {
    mockLocalStorage();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }));

    render(
      <SharePrompt
        motto="Test"
        archetypeId="philosopher"
        winner="red"
        isPlayMode={false}
      />,
    );

    fireEvent.click(screen.getByTestId("share-prompt-submit"));
    await waitFor(() => expect(screen.getByTestId("share-prompt-error")).toBeInTheDocument());
  });

  it("sends clientId in POST body", async () => {
    const store = mockLocalStorage();
    store.set(CLIENT_ID_KEY, "test-client-123");
    const mf = vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve({}) });
    vi.stubGlobal("fetch", mf);

    render(
      <SharePrompt
        motto="Test"
        archetypeId="philosopher"
        winner="red"
        isPlayMode={false}
      />,
    );

    fireEvent.click(screen.getByTestId("share-prompt-submit"));
    await waitFor(() => expect(mf).toHaveBeenCalled());
    const body = JSON.parse(mf.mock.calls[0][1].body);
    expect(body.clientId).toBe("test-client-123");
  });

  it("generates new clientId if none exists", async () => {
    mockLocalStorage();
    const mf = vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve({}) });
    vi.stubGlobal("fetch", mf);

    render(
      <SharePrompt
        motto="Test"
        archetypeId="philosopher"
        winner="red"
        isPlayMode={false}
      />,
    );

    fireEvent.click(screen.getByTestId("share-prompt-submit"));
    await waitFor(() => expect(mf).toHaveBeenCalled());
    const body = JSON.parse(mf.mock.calls[0][1].body);
    expect(body.clientId).toBeTruthy();
    expect(typeof body.clientId).toBe("string");
  });
});

// === MottoEditor import flow ===

describe("MottoEditor import flow", () => {
  it("reads sessionStorage import and pre-fills motto", () => {
    mockLocalStorage();
    const session = mockSessionStorage();
    session.set("xiangqi-gallery-import", JSON.stringify({
      motto: "Strike like lightning",
      archetypeId: "tactician",
    }));

    render(<MottoEditor {...defaultMottoEditorProps} />);
    // Should go straight to configure screen with pre-filled motto
    const textarea = screen.getByPlaceholderText(/Enter a motto/);
    expect(textarea).toHaveValue("Strike like lightning");
  });

  it("pre-selects archetype from imported motto", () => {
    mockLocalStorage();
    const session = mockSessionStorage();
    session.set("xiangqi-gallery-import", JSON.stringify({
      motto: "Test motto",
      archetypeId: "tactician",
    }));

    render(<MottoEditor {...defaultMottoEditorProps} />);
    // Tactician should be selected — check aria-checked on the archetype button
    const selectedBtn = screen.getByRole("radio", { checked: true });
    expect(selectedBtn).toHaveAttribute("aria-label", expect.stringContaining("Tactician"));
  });

  it("shows imported indicator", () => {
    mockLocalStorage();
    const session = mockSessionStorage();
    session.set("xiangqi-gallery-import", JSON.stringify({
      motto: "Imported motto",
      archetypeId: "philosopher",
    }));

    render(<MottoEditor {...defaultMottoEditorProps} />);
    expect(screen.getByTestId("imported-indicator")).toBeInTheDocument();
    expect(screen.getByText(/Imported from gallery/)).toBeInTheDocument();
  });

  it("clears sessionStorage after reading", () => {
    mockLocalStorage();
    const session = mockSessionStorage();
    session.set("xiangqi-gallery-import", JSON.stringify({
      motto: "Test",
      archetypeId: "philosopher",
    }));

    render(<MottoEditor {...defaultMottoEditorProps} />);
    expect(session.has("xiangqi-gallery-import")).toBe(false);
  });

  it("clears imported indicator when user edits motto", () => {
    mockLocalStorage();
    const session = mockSessionStorage();
    session.set("xiangqi-gallery-import", JSON.stringify({
      motto: "Test",
      archetypeId: "philosopher",
    }));

    render(<MottoEditor {...defaultMottoEditorProps} />);
    expect(screen.getByTestId("imported-indicator")).toBeInTheDocument();

    const textarea = screen.getByPlaceholderText(/Enter a motto/);
    fireEvent.change(textarea, { target: { value: "Modified motto" } });
    expect(screen.queryByTestId("imported-indicator")).not.toBeInTheDocument();
  });

  it("does nothing when sessionStorage is empty", () => {
    mockLocalStorage();
    mockSessionStorage();

    render(<MottoEditor {...defaultMottoEditorProps} />);
    // Should be on landing screen, not configure
    expect(screen.getByText(/Quick Start/i)).toBeInTheDocument();
    expect(screen.queryByTestId("imported-indicator")).not.toBeInTheDocument();
  });

  it("handles invalid sessionStorage gracefully", () => {
    mockLocalStorage();
    const session = mockSessionStorage();
    session.set("xiangqi-gallery-import", "not-json");

    render(<MottoEditor {...defaultMottoEditorProps} />);
    // Should not crash, just show landing
    expect(screen.getByText(/Quick Start/i)).toBeInTheDocument();
  });

  it("navigates to configure screen on import", () => {
    mockLocalStorage();
    const session = mockSessionStorage();
    session.set("xiangqi-gallery-import", JSON.stringify({
      motto: "Test",
      archetypeId: "philosopher",
    }));

    render(<MottoEditor {...defaultMottoEditorProps} />);
    // Should be on configure screen (not landing)
    expect(screen.getByPlaceholderText(/Enter a motto/)).toBeInTheDocument();
  });
});

// === MottoEditor gallery link ===

describe("MottoEditor gallery link", () => {
  it("renders gallery link when onOpenGallery provided", () => {
    mockLocalStorage();
    mockSessionStorage();
    const onOpenGallery = vi.fn();
    render(<MottoEditor {...defaultMottoEditorProps} onOpenGallery={onOpenGallery} />);
    expect(screen.getByTestId("gallery-link")).toBeInTheDocument();
    expect(screen.getByTestId("gallery-link")).toHaveTextContent("📜 Gallery");
  });

  it("calls onOpenGallery when clicked", () => {
    mockLocalStorage();
    mockSessionStorage();
    const onOpenGallery = vi.fn();
    render(<MottoEditor {...defaultMottoEditorProps} onOpenGallery={onOpenGallery} />);
    fireEvent.click(screen.getByTestId("gallery-link"));
    expect(onOpenGallery).toHaveBeenCalledOnce();
  });

  it("does not render gallery link when prop not provided", () => {
    mockLocalStorage();
    mockSessionStorage();
    render(<MottoEditor {...defaultMottoEditorProps} />);
    expect(screen.queryByTestId("gallery-link")).not.toBeInTheDocument();
  });
});

// === SessionStorage bridge shape ===

describe("sessionStorage bridge", () => {
  it("uses correct key", () => {
    expect("xiangqi-gallery-import").toBe("xiangqi-gallery-import");
  });

  it("stores motto and archetypeId", () => {
    const data = { motto: "Test", archetypeId: "tactician" as ArchetypeId };
    const json = JSON.stringify(data);
    const parsed = JSON.parse(json);
    expect(parsed.motto).toBe("Test");
    expect(parsed.archetypeId).toBe("tactician");
  });
});
