/**
 * Layout — 3-column grid for Xiangqi Clash.
 *
 * Left panel (280px): Red PlayerCard + controls
 * Center (flex): Board + advantage bar
 * Right panel (320px): Black PlayerCard + commentary + move history
 */

import type { ReactNode } from "react";

export interface LayoutProps {
  leftPanel: ReactNode;
  center: ReactNode;
  rightPanel: ReactNode;
  header: ReactNode;
  statusBar: ReactNode;
}

export function Layout({
  leftPanel,
  center,
  rightPanel,
  header,
  statusBar,
}: LayoutProps) {
  return (
    <div className="flex flex-col h-screen overflow-hidden">
      {/* Header */}
      <header className="flex-shrink-0">{header}</header>

      {/* Main Content */}
      <main className="flex-1 flex min-h-0 px-4 gap-4">
        {/* Left Panel */}
        <aside className="w-[280px] flex-shrink-0 flex flex-col gap-3 py-3 overflow-y-auto">
          {leftPanel}
        </aside>

        {/* Center — Board */}
        <div className="flex-1 flex items-center justify-center py-3">
          {center}
        </div>

        {/* Right Panel */}
        <aside className="w-[320px] flex-shrink-0 flex flex-col gap-3 py-3 overflow-hidden">
          {rightPanel}
        </aside>
      </main>

      {/* Status Bar */}
      <footer className="flex-shrink-0">{statusBar}</footer>
    </div>
  );
}
