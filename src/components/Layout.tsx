/**
 * Layout — responsive layout for Xiangqi Clash.
 *
 * Desktop (≥1024px): 3-column grid — left panel (280px) + center board + right panel (320px)
 * Tablet (640-1023px): Board centered + split panels below (commentary 60%, moves 40%)
 * Mobile (<640px): Board full-width + tabbed panels below
 *
 * Phase 18: responsive breakpoint system.
 */

import type { ReactNode } from "react";
import { MobileTabBar } from "./MobileTabBar";
import { SkipToContent } from "./SkipToContent";
import type { Breakpoint } from "../hooks/useBoardSize";

export interface LayoutProps {
  leftPanel: ReactNode;
  center: ReactNode;
  rightPanel: ReactNode;
  header: ReactNode;
  statusBar: ReactNode;
  /** Current breakpoint from useBoardSize() */
  breakpoint?: Breakpoint;
  /** Separate panel content for mobile tab bar (optional — falls back to leftPanel/rightPanel) */
  chatPanel?: ReactNode;
  movesPanel?: ReactNode;
  controlsPanel?: ReactNode;
}

export function Layout({
  leftPanel,
  center,
  rightPanel,
  header,
  statusBar,
  breakpoint = "desktop",
  chatPanel,
  movesPanel,
  controlsPanel,
}: LayoutProps) {
  const isMobile = breakpoint === "mobile";
  const isTablet = breakpoint === "tablet";
  const isDesktop = breakpoint === "desktop";

  return (
    <div className="flex flex-col h-screen overflow-hidden">
      {/* Skip-to-content link for keyboard users (Phase 19) */}
      <SkipToContent />

      {/* Header */}
      <header className="flex-shrink-0">{header}</header>

      {/* Desktop: 3-column layout */}
      {isDesktop && (
        <main className="flex-1 flex min-h-0 px-4 gap-4">
          <aside className="w-[280px] min-w-[200px] flex-shrink flex flex-col gap-3 py-3 overflow-y-auto">
            {leftPanel}
          </aside>
          <div className="flex-1 flex items-center justify-center py-3 min-w-0">
            {center}
          </div>
          <aside className="w-[320px] min-w-[240px] flex-shrink flex flex-col gap-3 py-3 overflow-hidden">
            {rightPanel}
          </aside>
        </main>
      )}

      {/* Tablet: board centered + split panels below */}
      {isTablet && (
        <>
          <div className="flex items-center justify-center py-3 px-8 flex-shrink-0">
            {center}
          </div>
          <div className="flex-1 flex gap-3 px-4 py-2 min-h-0 overflow-hidden">
            <div className="flex-[3] overflow-y-auto min-w-0">
              {chatPanel ?? rightPanel}
            </div>
            <div className="flex-[2] overflow-y-auto min-w-0">
              {movesPanel ?? leftPanel}
            </div>
          </div>
        </>
      )}

      {/* Mobile: board full-width + tabbed panels */}
      {isMobile && (
        <>
          <div className="flex items-center justify-center py-2 px-4 flex-shrink-0">
            {center}
          </div>
          <MobileTabBar
            chatPanel={chatPanel ?? rightPanel}
            movesPanel={movesPanel ?? leftPanel}
            controlsPanel={controlsPanel ?? null}
          />
        </>
      )}

      {/* Status Bar */}
      <footer className="flex-shrink-0">{statusBar}</footer>
    </div>
  );
}

