/**
 * ChatPanel — live chat for watch party rooms.
 *
 * Features:
 * - Message list with auto-scroll
 * - 200-char input with rate limiting indicator
 * - System messages styled differently
 * - 'Message not sent' feedback on keyword block (SC #43)
 * - PredictionPanel embedded at top
 */

import { useState, useRef, useEffect, useCallback } from "react";
import type { ChatMessage, PredictionState, PredictionChoice, EmojiReaction } from "../data/watch-party-types";
import { CHAT_MAX_LENGTH, EMOJI_REACTIONS } from "../data/watch-party-types";
import { PredictionPanel } from "./PredictionPanel";

export interface ChatPanelProps {
  messages: ChatMessage[];
  prediction: PredictionState;
  onSendChat: (text: string) => { sent: boolean; reason?: string };
  onPredict: (choice: PredictionChoice) => void;
  onSendEmoji: (emoji: EmojiReaction) => void;
  chatCooldown: number;
  isConnected: boolean;
  /** Hide prediction panel (mobile "chat" tab separates chat from predict) */
  showPrediction?: boolean;
}

export function ChatPanel({
  messages, prediction, onSendChat, onPredict, onSendEmoji,
  chatCooldown, isConnected, showPrediction = true,
}: ChatPanelProps) {
  const [input, setInput] = useState("");
  const [sendError, setSendError] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const errorTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Auto-scroll on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView?.({ behavior: "smooth" });
  }, [messages.length]);

  // Clear send error after 3s
  useEffect(() => {
    if (!sendError) return;
    errorTimerRef.current = setTimeout(() => setSendError(null), 3000);
    return () => { if (errorTimerRef.current) clearTimeout(errorTimerRef.current); };
  }, [sendError]);

  const handleSend = useCallback(() => {
    const result = onSendChat(input);
    if (result.sent) {
      setInput("");
      setSendError(null);
    } else if (result.reason) {
      setSendError(result.reason);
    }
  }, [input, onSendChat]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  }, [handleSend]);

  return (
    <div className="flex flex-col h-full" data-testid="chat-panel">
      {/* Prediction panel at top */}
      {showPrediction && <PredictionPanel prediction={prediction} onPredict={onPredict} />}

      {/* Emoji reaction bar */}
      <div className="flex gap-1 px-3 py-1.5 border-b border-[var(--border-subtle)]" data-testid="emoji-bar">
        {EMOJI_REACTIONS.map(emoji => (
          <button
            key={emoji}
            onClick={() => onSendEmoji(emoji)}
            className="text-base cursor-pointer hover:scale-125 transition-transform"
            aria-label={`React with ${emoji}`}
            data-testid={`emoji-${emoji}`}
          >
            {emoji}
          </button>
        ))}
      </div>

      {/* Chat messages */}
      <div className="flex-1 overflow-y-auto px-3 py-2 space-y-1" data-testid="chat-messages">
        {messages.length === 0 && (
          <p className="text-xs text-[var(--text-tertiary)] italic text-center py-4">
            No messages yet. Say hi!
          </p>
        )}
        {messages.map(msg => (
          <div key={msg.id} className="text-xs" data-testid={`chat-msg-${msg.id}`}>
            {msg.type === "system" ? (
              <span className="text-[var(--text-tertiary)] italic">{msg.text}</span>
            ) : msg.type === "prediction" ? (
              <span className="text-[#FBBF24]">🔮 {msg.sender}: {msg.text}</span>
            ) : (
              <>
                <span className="font-medium text-[var(--text-secondary)]">{msg.sender}</span>
                <span className="text-[var(--text-tertiary)]">: </span>
                <span className="text-[var(--text-primary)]">{msg.text}</span>
              </>
            )}
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>

      {/* Send error indicator (SC #43) */}
      {sendError && (
        <div className="px-3 py-1 text-[10px] text-[#F87171]" data-testid="chat-send-error">
          {sendError}
        </div>
      )}

      {/* Chat input */}
      <div className="border-t border-[var(--border-subtle)] p-2">
        <div className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={e => setInput(e.target.value.slice(0, CHAT_MAX_LENGTH))}
            onKeyDown={handleKeyDown}
            placeholder={isConnected ? "Type a message..." : "Disconnected"}
            disabled={!isConnected}
            className="flex-1 px-2 py-1.5 rounded text-xs bg-[var(--bg-tertiary)] text-[var(--text-primary)] border border-[var(--border-subtle)] outline-none disabled:opacity-50"
            maxLength={CHAT_MAX_LENGTH}
            data-testid="chat-input"
          />
          <button
            onClick={handleSend}
            disabled={!isConnected || !input.trim() || chatCooldown > 0}
            className="px-3 py-1.5 rounded text-xs bg-[var(--bg-tertiary)] text-[var(--text-primary)] cursor-pointer hover:bg-[var(--border-subtle)] disabled:opacity-50 disabled:cursor-default"
            data-testid="chat-send"
          >
            Send
          </button>
        </div>
        {/* Rate limit indicator */}
        {chatCooldown > 0 && (
          <p className="text-[10px] text-[var(--text-tertiary)] mt-1" data-testid="chat-cooldown">
            Wait {Math.ceil(chatCooldown / 1000)}s...
          </p>
        )}
        {/* Character count when approaching limit */}
        {input.length > 150 && (
          <p className="text-[10px] text-[var(--text-tertiary)] mt-1" data-testid="chat-char-count">
            {input.length}/{CHAT_MAX_LENGTH}
          </p>
        )}
      </div>
    </div>
  );
}
