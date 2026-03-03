/**
 * SpeakingIndicator — three-bar sound wave animation.
 *
 * Universal "audio playing" indicator. Three vertical bars
 * oscillating at staggered rates. Used in Header VoiceToggle
 * and Commentary panel header.
 *
 * Phase 17.
 */

export interface SpeakingIndicatorProps {
  /** Height of the indicator container in pixels */
  size?: number;
  /** CSS class override */
  className?: string;
}

export function SpeakingIndicator({
  size = 12,
  className = "",
}: SpeakingIndicatorProps) {
  return (
    <span
      className={`voice-bars ${className}`}
      style={{ height: `${size}px` }}
      data-testid="speaking-indicator"
      aria-hidden="true"
    >
      <span />
      <span />
      <span />
    </span>
  );
}
