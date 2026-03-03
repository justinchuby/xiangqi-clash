/**
 * Tests for responsive Layout and Header components.
 *
 * Phase 18: 3-breakpoint system.
 *
 * @vitest-environment jsdom
 */

import { describe, it, expect, afterEach } from "vitest";
import { render, cleanup } from "@testing-library/react";
import { Layout } from "../Layout";
import { Header } from "../Header";

afterEach(cleanup);

// === Layout Tests ===

describe("Layout responsive", () => {
  const defaultProps = {
    leftPanel: <div data-testid="left-panel">Left</div>,
    center: <div data-testid="center">Board</div>,
    rightPanel: <div data-testid="right-panel">Right</div>,
    header: <div data-testid="header">Header</div>,
    statusBar: <div data-testid="status-bar">Status</div>,
  };

  it("renders desktop 3-column layout", () => {
    const { container } = render(<Layout {...defaultProps} breakpoint="desktop" />);
    expect(container.querySelector("[data-testid='center']")).not.toBeNull();
    expect(container.querySelector("[data-testid='left-panel']")).not.toBeNull();
    expect(container.querySelector("[data-testid='right-panel']")).not.toBeNull();
  });

  it("renders tablet layout with split panels", () => {
    const { container } = render(
      <Layout
        {...defaultProps}
        breakpoint="tablet"
        chatPanel={<div data-testid="chat-panel">Chat</div>}
        movesPanel={<div data-testid="moves-panel">Moves</div>}
      />,
    );
    expect(container.querySelector("[data-testid='center']")).not.toBeNull();
    expect(container.querySelector("[data-testid='chat-panel']")).not.toBeNull();
    expect(container.querySelector("[data-testid='moves-panel']")).not.toBeNull();
  });

  it("renders mobile layout with tab bar", () => {
    const { container } = render(
      <Layout
        {...defaultProps}
        breakpoint="mobile"
        chatPanel={<div data-testid="chat-panel">Chat</div>}
        movesPanel={<div data-testid="moves-panel">Moves</div>}
        controlsPanel={<div data-testid="controls-panel">Controls</div>}
      />,
    );
    expect(container.querySelector("[data-testid='center']")).not.toBeNull();
    expect(container.querySelector("[data-testid='mobile-tab-chat']")).not.toBeNull();
    expect(container.querySelector("[data-testid='mobile-tab-moves']")).not.toBeNull();
    expect(container.querySelector("[data-testid='mobile-tab-controls']")).not.toBeNull();
  });

  it("defaults to desktop breakpoint", () => {
    const { container } = render(<Layout {...defaultProps} />);
    expect(container.querySelector("[data-testid='left-panel']")).not.toBeNull();
    expect(container.querySelector("[data-testid='right-panel']")).not.toBeNull();
  });

  it("always renders header and status bar", () => {
    for (const bp of ["mobile", "tablet", "desktop"] as const) {
      const { container, unmount } = render(<Layout {...defaultProps} breakpoint={bp} />);
      expect(container.querySelector("[data-testid='header']")).not.toBeNull();
      expect(container.querySelector("[data-testid='status-bar']")).not.toBeNull();
      unmount();
    }
  });

  it("mobile falls back to rightPanel when chatPanel not provided", () => {
    const { container } = render(<Layout {...defaultProps} breakpoint="mobile" />);
    expect(container.querySelector("[data-testid='mobile-tab-chat']")).not.toBeNull();
  });
});

// === Header Responsive Tests ===

describe("Header responsive", () => {
  const defaultProps = {
    isPlaying: true,
    isPaused: false,
    speed: "medium" as const,
    onSetSpeed: () => {},
    onTogglePause: () => {},
    onReset: () => {},
    acpAvailable: true,
  };

  it("shows full title on desktop", () => {
    const { container } = render(<Header {...defaultProps} breakpoint="desktop" />);
    expect(container.querySelector("h1")!.textContent).toBe("⚔ Xiangqi Clash");
  });

  it("shows abbreviated title on mobile", () => {
    const { container } = render(<Header {...defaultProps} breakpoint="mobile" />);
    expect(container.querySelector("h1")!.textContent).toBe("⚔ Xiangqi");
  });

  it("hides engine-only badge on mobile", () => {
    const { container } = render(<Header {...defaultProps} acpAvailable={false} breakpoint="mobile" />);
    expect(container.textContent).not.toContain("Engine-only mode");
  });

  it("shows engine-only badge on desktop when ACP unavailable", () => {
    const { container } = render(<Header {...defaultProps} acpAvailable={false} breakpoint="desktop" />);
    expect(container.textContent).toContain("Engine-only mode");
  });

  it("hides difficulty badge on mobile", () => {
    const { container } = render(<Header {...defaultProps} difficultyBadge="🟡 Easy" breakpoint="mobile" />);
    expect(container.querySelector("[data-testid='difficulty-badge']")).toBeNull();
  });

  it("shows difficulty badge on desktop", () => {
    const { container } = render(<Header {...defaultProps} difficultyBadge="🟡 Easy" breakpoint="desktop" />);
    expect(container.querySelector("[data-testid='difficulty-badge']")).not.toBeNull();
  });

  it("mobile stats button shows icon only", () => {
    const { container } = render(<Header {...defaultProps} onOpenStats={() => {}} breakpoint="mobile" />);
    const btn = container.querySelector("[aria-label='View battle stats']")!;
    expect(btn.textContent).toBe("📊");
  });

  it("desktop stats button shows icon + text", () => {
    const { container } = render(<Header {...defaultProps} onOpenStats={() => {}} breakpoint="desktop" />);
    const btn = container.querySelector("[aria-label='View battle stats']")!;
    expect(btn.textContent).toContain("Stats");
  });

  it("mobile sound toggle has 44px touch target", () => {
    const { container } = render(<Header {...defaultProps} isMuted={false} onToggleMute={() => {}} breakpoint="mobile" />);
    const btn = container.querySelector("[aria-label='Toggle sound']")!;
    expect(btn.className).toContain("min-w-[44px]");
    expect(btn.className).toContain("min-h-[44px]");
  });

  it("defaults to desktop breakpoint", () => {
    const { container } = render(<Header {...defaultProps} />);
    expect(container.querySelector("h1")!.textContent).toBe("⚔ Xiangqi Clash");
  });
});
