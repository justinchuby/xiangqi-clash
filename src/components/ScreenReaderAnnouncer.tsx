/**
 * ScreenReaderAnnouncer — visually-hidden aria-live region for
 * dynamic announcements to screen readers.
 *
 * Usage: Update the `message` prop to announce game events.
 * The component renders a visually-hidden `<div>` with aria-live.
 *
 * Phase 19: Accessibility.
 */

export interface ScreenReaderAnnouncerProps {
  /** Current announcement text. Change triggers screen reader announcement. */
  message: string;
  /** Politeness level: "assertive" interrupts, "polite" waits */
  politeness?: "assertive" | "polite";
}

export function ScreenReaderAnnouncer({
  message,
  politeness = "assertive",
}: ScreenReaderAnnouncerProps) {
  return (
    <div
      {...(politeness === "polite" ? { role: "status" } : {})}
      aria-live={politeness}
      aria-atomic="true"
      className="sr-only"
      data-testid="sr-announcer"
    >
      {message}
    </div>
  );
}
