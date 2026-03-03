/**
 * SkipToContent — skip navigation link for keyboard users.
 *
 * Hidden off-screen by default, slides into view when focused via Tab.
 * Jumps focus to the main board container (#main-board).
 *
 * Phase 19: Accessibility.
 */

import { useTranslation } from "react-i18next";

export interface SkipToContentProps {
  /** Target element ID to skip to (default: "main-board") */
  targetId?: string;
}

export function SkipToContent({
  targetId = "main-board",
}: SkipToContentProps) {
  const { t } = useTranslation();
  return (
    <a
      href={`#${targetId}`}
      className="skip-link"
      data-testid="skip-to-content"
    >
      {t("a11y.skipToBoard")}
    </a>
  );
}
