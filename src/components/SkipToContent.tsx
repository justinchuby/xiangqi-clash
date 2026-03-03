/**
 * SkipToContent — skip navigation link for keyboard users.
 *
 * Hidden off-screen by default, slides into view when focused via Tab.
 * Jumps focus to the main board container (#main-board).
 *
 * Phase 19: Accessibility.
 */

export interface SkipToContentProps {
  /** Target element ID to skip to (default: "main-board") */
  targetId?: string;
  /** Link text (default: "Skip to board") */
  label?: string;
}

export function SkipToContent({
  targetId = "main-board",
  label = "Skip to board",
}: SkipToContentProps) {
  return (
    <a
      href={`#${targetId}`}
      className="skip-link"
      data-testid="skip-to-content"
    >
      {label}
    </a>
  );
}
