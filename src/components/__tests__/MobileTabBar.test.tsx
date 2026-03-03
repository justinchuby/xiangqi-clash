/**
 * Tests for MobileTabBar — tab navigation for mobile/tablet panels.
 *
 * Phase 18.
 *
 * @vitest-environment jsdom
 */

import { describe, it, expect, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { MobileTabBar } from "../MobileTabBar";

afterEach(cleanup);

const chatContent = <div data-testid="chat-content">Chat panel</div>;
const movesContent = <div data-testid="moves-content">Moves panel</div>;
const controlsContent = <div data-testid="controls-content">Controls panel</div>;

describe("MobileTabBar", () => {
  it("renders 3 tab buttons", () => {
    const { container } = render(
      <MobileTabBar
        chatPanel={chatContent}
        movesPanel={movesContent}
        controlsPanel={controlsContent}
      />,
    );
    expect(container.querySelector("[data-testid='mobile-tab-chat']")).not.toBeNull();
    expect(container.querySelector("[data-testid='mobile-tab-moves']")).not.toBeNull();
    expect(container.querySelector("[data-testid='mobile-tab-controls']")).not.toBeNull();
  });

  it("defaults to chat tab active", () => {
    const { container } = render(
      <MobileTabBar
        chatPanel={chatContent}
        movesPanel={movesContent}
        controlsPanel={controlsContent}
      />,
    );
    const chatTab = container.querySelector("[data-testid='mobile-tab-chat']")!;
    expect(chatTab.getAttribute("aria-selected")).toBe("true");
    expect(container.querySelector("[data-testid='chat-content']")).not.toBeNull();
  });

  it("switches to moves tab on click", () => {
    const { container } = render(
      <MobileTabBar
        chatPanel={chatContent}
        movesPanel={movesContent}
        controlsPanel={controlsContent}
      />,
    );
    const movesTab = container.querySelector("[data-testid='mobile-tab-moves']")!;
    fireEvent.click(movesTab);
    expect(movesTab.getAttribute("aria-selected")).toBe("true");
    expect(container.querySelector("[data-testid='moves-content']")).not.toBeNull();
  });

  it("switches to controls tab on click", () => {
    const { container } = render(
      <MobileTabBar
        chatPanel={chatContent}
        movesPanel={movesContent}
        controlsPanel={controlsContent}
      />,
    );
    const controlsTab = container.querySelector("[data-testid='mobile-tab-controls']")!;
    fireEvent.click(controlsTab);
    expect(controlsTab.getAttribute("aria-selected")).toBe("true");
    expect(container.querySelector("[data-testid='controls-content']")).not.toBeNull();
  });

  it("respects defaultTab prop", () => {
    const { container } = render(
      <MobileTabBar
        chatPanel={chatContent}
        movesPanel={movesContent}
        controlsPanel={controlsContent}
        defaultTab="moves"
      />,
    );
    const movesTab = container.querySelector("[data-testid='mobile-tab-moves']")!;
    expect(movesTab.getAttribute("aria-selected")).toBe("true");
    expect(container.querySelector("[data-testid='moves-content']")).not.toBeNull();
  });

  it("tab buttons have role='tab'", () => {
    const { container } = render(
      <MobileTabBar
        chatPanel={chatContent}
        movesPanel={movesContent}
        controlsPanel={controlsContent}
      />,
    );
    const tabs = container.querySelectorAll("[role='tab']");
    expect(tabs).toHaveLength(3);
  });

  it("tab panel has role='tabpanel'", () => {
    const { container } = render(
      <MobileTabBar
        chatPanel={chatContent}
        movesPanel={movesContent}
        controlsPanel={controlsContent}
      />,
    );
    const panels = container.querySelectorAll("[role='tabpanel']");
    expect(panels).toHaveLength(1);
  });

  it("tab bar has role='tablist'", () => {
    const { container } = render(
      <MobileTabBar
        chatPanel={chatContent}
        movesPanel={movesContent}
        controlsPanel={controlsContent}
      />,
    );
    expect(container.querySelector("[role='tablist']")).not.toBeNull();
  });

  it("only shows one panel at a time", () => {
    const { container } = render(
      <MobileTabBar
        chatPanel={chatContent}
        movesPanel={movesContent}
        controlsPanel={controlsContent}
      />,
    );
    // Chat is default active
    expect(container.querySelector("[data-testid='chat-content']")).not.toBeNull();
    expect(container.querySelector("[data-testid='moves-content']")).toBeNull();
    expect(container.querySelector("[data-testid='controls-content']")).toBeNull();
  });

  it("tab buttons have min-h-[44px] for touch targets", () => {
    const { container } = render(
      <MobileTabBar
        chatPanel={chatContent}
        movesPanel={movesContent}
        controlsPanel={controlsContent}
      />,
    );
    const chatTab = container.querySelector("[data-testid='mobile-tab-chat']")!;
    expect(chatTab.className).toContain("min-h-[44px]");
  });
});
