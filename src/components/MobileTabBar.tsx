/**
 * MobileTabBar — tab navigation for mobile/tablet panel switching.
 *
 * Three tabs: 💬 Chat | 📜 Moves | ⚙️ Controls
 * Shown only on viewports <1024px (lg breakpoint).
 *
 * Phase 18.
 */

import { useState } from "react";
import type { ReactNode } from "react";

// === Types ===

export type MobileTab = "chat" | "moves" | "controls";

export interface MobileTabBarProps {
  /** Content for each tab panel */
  chatPanel: ReactNode;
  movesPanel: ReactNode;
  controlsPanel: ReactNode;
  /** Default active tab */
  defaultTab?: MobileTab;
}

// === Tab Config ===

const TAB_CONFIG: { id: MobileTab; label: string; icon: string }[] = [
  { id: "chat", label: "Chat", icon: "💬" },
  { id: "moves", label: "Moves", icon: "📜" },
  { id: "controls", label: "Controls", icon: "⚙️" },
];

// === Component ===

export function MobileTabBar({
  chatPanel,
  movesPanel,
  controlsPanel,
  defaultTab = "chat",
}: MobileTabBarProps) {
  const [activeTab, setActiveTab] = useState<MobileTab>(defaultTab);

  const panels: Record<MobileTab, ReactNode> = {
    chat: chatPanel,
    moves: movesPanel,
    controls: controlsPanel,
  };

  return (
    <div className="flex flex-col min-h-0 flex-1">
      {/* Tab bar */}
      <div
        className="flex items-center h-9 flex-shrink-0"
        style={{
          background: "var(--bg-secondary)",
          borderTop: "1px solid var(--border-subtle)",
        }}
        role="tablist"
        aria-label="Panel navigation"
      >
        {TAB_CONFIG.map((tab) => (
          <button
            key={tab.id}
            role="tab"
            aria-selected={activeTab === tab.id}
            aria-controls={`tabpanel-${tab.id}`}
            className={`flex-1 flex items-center justify-center gap-1 px-4 py-2 text-xs font-medium transition-colors min-h-[44px] ${
              activeTab === tab.id
                ? "text-[var(--text-primary)] border-b-2 border-[var(--player-red-primary)]"
                : "text-[var(--text-tertiary)] hover:text-[var(--text-secondary)]"
            }`}
            onClick={() => setActiveTab(tab.id)}
            data-testid={`mobile-tab-${tab.id}`}
          >
            <span>{tab.icon}</span>
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* Active panel */}
      <div
        id={`tabpanel-${activeTab}`}
        role="tabpanel"
        aria-labelledby={`mobile-tab-${activeTab}`}
        className="flex-1 overflow-y-auto px-3 py-2 min-h-0"
        data-testid={`mobile-panel-${activeTab}`}
      >
        {panels[activeTab]}
      </div>
    </div>
  );
}
