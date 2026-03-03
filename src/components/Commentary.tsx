/**
 * Commentary panel — displays LLM reasoning and move commentary.
 *
 * In full mode: shows deliberation (collapsible) + post-move commentary.
 * In engine-only mode: shows template-based commentary.
 * Auto-scrolls to latest entry with '↓ New' badge on scroll-up.
 */

import { useRef, useEffect, useState, useCallback } from "react";
import { useTranslation } from "react-i18next";
import { SpeakingIndicator } from "./SpeakingIndicator";
import type { Side } from "../types";

export interface CommentaryEntry {
  id: number;
  text: string;
  player: Side;
  moveNumber: number;
  isDeliberation?: boolean;
  timestamp: number;
}

export interface CommentaryProps {
  entries: CommentaryEntry[];
  /** Whether voice engine is currently speaking (for indicator) */
  isSpeaking?: boolean;
}

export function Commentary({ entries, isSpeaking = false }: CommentaryProps) {
  const { t } = useTranslation();
  const containerRef = useRef<HTMLDivElement>(null);
  const [isAutoScroll, setIsAutoScroll] = useState(true);
  const [hasNew, setHasNew] = useState(false);
  const prevCountRef = useRef(entries.length);

  const handleScroll = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
    setIsAutoScroll(atBottom);
    if (atBottom) setHasNew(false);
  }, []);

  useEffect(() => {
    if (entries.length > prevCountRef.current) {
      if (isAutoScroll) {
        containerRef.current?.scrollTo({
          top: containerRef.current.scrollHeight,
          behavior: "smooth",
        });
      } else {
        setHasNew(true);
      }
    }
    prevCountRef.current = entries.length;
  }, [entries.length, isAutoScroll]);

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between px-3 py-2 border-b border-[var(--border-subtle)]">
        <div className="flex items-center gap-1.5">
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            {t("commentary.title")}
          </h3>
          {isSpeaking && (
            <span className="hidden md:inline-flex" data-testid="commentary-speaking-indicator">
              <SpeakingIndicator size={10} />
            </span>
          )}
        </div>
        <span className="text-xs text-[var(--text-tertiary)]">
          {entries.length}
        </span>
      </div>

      <div className="relative flex-1 min-h-0">
        <div
          ref={containerRef}
          onScroll={handleScroll}
          className="h-full overflow-y-auto px-3 py-2 space-y-2"
          role="log"
          aria-live="polite"
        >
          {entries.map((entry) => (
            <CommentaryItem key={entry.id} entry={entry} />
          ))}
        </div>

        {hasNew && (
          <button
            onClick={() => {
              containerRef.current?.scrollTo({
                top: containerRef.current.scrollHeight,
                behavior: "smooth",
              });
              setHasNew(false);
            }}
            className="absolute bottom-2 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full text-xs text-white cursor-pointer"
            style={{
              background: "var(--player-red-primary)",
              animation: "slide-up 200ms ease-out",
            }}
          >
            ↓ New
          </button>
        )}
      </div>
    </div>
  );
}

function CommentaryItem({ entry }: { entry: CommentaryEntry }) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const playerColor = `var(--player-${entry.player}-primary)`;

  if (entry.isDeliberation) {
    return (
      <div className="text-xs">
        <button
          onClick={() => setExpanded(!expanded)}
          className="flex items-center gap-1 text-[var(--text-tertiary)] hover:text-[var(--text-secondary)] cursor-pointer"
        >
          <span>💭</span>
          <span>{expanded ? t("commentary.hideThinking") : t("commentary.showThinking")}</span>
        </button>
        {expanded && (
          <p
            className="mt-1 pl-4 italic text-[var(--text-tertiary)] border-l-2"
            style={{ borderColor: playerColor }}
          >
            {entry.text}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="text-sm">
      <span className="text-xs text-[var(--text-tertiary)] mr-2">
        #{entry.moveNumber}
      </span>
      <span style={{ color: playerColor }}>{entry.text}</span>
    </div>
  );
}
