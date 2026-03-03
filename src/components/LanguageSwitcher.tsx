/**
 * LanguageSwitcher — native <select> for language switching.
 *
 * Stores preference in localStorage ("xiangqi-clash-lang").
 * Desktop: 32px height in Header. Mobile: 44px in Controls tab.
 * Uses native select for full accessibility (keyboard, screen reader, OS picker).
 *
 * Phase 19.
 */

import { useTranslation } from "react-i18next";
import { SUPPORTED_LANGUAGES, STORAGE_KEY } from "../i18n";

export interface LanguageSwitcherProps {
  /** Compact mode for mobile (44px touch target) */
  compact?: boolean;
}

export function LanguageSwitcher({ compact = false }: LanguageSwitcherProps) {
  const { i18n, t } = useTranslation();

  const handleChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const lang = e.target.value;
    i18n.changeLanguage(lang);
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      /* localStorage unavailable */
    }
  };

  return (
    <select
      value={i18n.language}
      onChange={handleChange}
      aria-label={t("language.ariaLabel")}
      data-testid="language-switcher"
      className={`appearance-none rounded-md cursor-pointer transition-colors
        bg-[var(--bg-tertiary)] text-[var(--text-secondary)]
        border border-[var(--border-subtle)]
        hover:border-[var(--text-tertiary)]
        focus-visible:outline-none focus-visible:border-[var(--player-red-primary)]
        focus-visible:shadow-[0_0_0_2px_rgba(239,68,68,0.25)]
        ${compact
          ? "min-h-[44px] text-sm px-3 pr-8"
          : "min-h-[32px] text-xs px-2 pr-7"
        }`}
      style={{
        backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12'%3E%3Cpath fill='%236B7194' d='M3 4.5L6 8l3-3.5H3z'/%3E%3C/svg%3E")`,
        backgroundRepeat: "no-repeat",
        backgroundPosition: `right ${compact ? "12px" : "8px"} center`,
        backgroundSize: "12px",
      }}
    >
      {SUPPORTED_LANGUAGES.map((lang) => (
        <option key={lang.code} value={lang.code}>
          {lang.label}
        </option>
      ))}
    </select>
  );
}
