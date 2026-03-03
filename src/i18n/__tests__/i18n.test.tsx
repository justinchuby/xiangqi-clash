/**
 * i18n infrastructure tests — config, locale completeness, LanguageSwitcher.
 *
 * Phase 19.
 *
 * @vitest-environment jsdom
 */

import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, fireEvent } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import i18n, { SUPPORTED_LANGUAGES, STORAGE_KEY } from "../index";
import en from "../locales/en.json";
import zhCN from "../locales/zh-CN.json";
import zhTW from "../locales/zh-TW.json";
import { LanguageSwitcher } from "../../components/LanguageSwitcher";

// Eagerly register Chinese resources for tests (config lazy-loads them at runtime)
beforeAll(() => {
  if (!i18n.hasResourceBundle("zh-CN", "translation")) {
    i18n.addResourceBundle("zh-CN", "translation", zhCN, true, true);
  }
  if (!i18n.hasResourceBundle("zh-TW", "translation")) {
    i18n.addResourceBundle("zh-TW", "translation", zhTW, true, true);
  }
});

// === Helper: flatten nested JSON keys ===

function flattenKeys(obj: Record<string, unknown>, prefix = ""): string[] {
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${k}` : k;
    if (typeof v === "object" && v !== null && !Array.isArray(v)) {
      keys.push(...flattenKeys(v as Record<string, unknown>, path));
    } else {
      keys.push(path);
    }
  }
  return keys.sort();
}

// === i18n Config Tests ===

describe("i18n config", () => {
  it("initializes with English as fallback", () => {
    expect(i18n.options.fallbackLng).toEqual(["en"]);
  });

  it("has all 3 supported languages loaded", () => {
    expect(i18n.hasResourceBundle("en", "translation")).toBe(true);
    expect(i18n.hasResourceBundle("zh-CN", "translation")).toBe(true);
    expect(i18n.hasResourceBundle("zh-TW", "translation")).toBe(true);
  });

  it("exports SUPPORTED_LANGUAGES with correct shape", () => {
    expect(SUPPORTED_LANGUAGES).toHaveLength(3);
    expect(SUPPORTED_LANGUAGES[0]).toEqual({ code: "en", label: "English" });
    expect(SUPPORTED_LANGUAGES[1]).toEqual({ code: "zh-CN", label: "简体中文" });
    expect(SUPPORTED_LANGUAGES[2]).toEqual({ code: "zh-TW", label: "繁體中文" });
  });

  it("exports STORAGE_KEY", () => {
    expect(STORAGE_KEY).toBe("xiangqi-clash-lang");
  });

  it("can change language at runtime", async () => {
    await i18n.changeLanguage("zh-CN");
    expect(i18n.language).toBe("zh-CN");
    // Translate a key
    expect(i18n.t("app.title")).toBe("象棋对战");
    // Switch back
    await i18n.changeLanguage("en");
    expect(i18n.t("app.title")).toBe("Xiangqi Clash");
  });

  it("falls back to English for unknown language", async () => {
    await i18n.changeLanguage("fr");
    // Should fall back to en
    expect(i18n.t("app.title")).toBe("Xiangqi Clash");
    await i18n.changeLanguage("en");
  });
});

// === Locale Completeness Tests ===

describe("locale completeness", () => {
  const enKeys = flattenKeys(en);
  const zhCNKeys = flattenKeys(zhCN);
  const zhTWKeys = flattenKeys(zhTW);

  it("en.json has >100 translation keys", () => {
    expect(enKeys.length).toBeGreaterThan(100);
  });

  it("zh-CN.json has same keys as en.json", () => {
    const missing = enKeys.filter((k) => !zhCNKeys.includes(k));
    expect(missing).toEqual([]);
  });

  it("zh-TW.json has same keys as en.json", () => {
    const missing = enKeys.filter((k) => !zhTWKeys.includes(k));
    expect(missing).toEqual([]);
  });

  it("zh-CN.json has no extra keys beyond en.json", () => {
    const extra = zhCNKeys.filter((k) => !enKeys.includes(k));
    expect(extra).toEqual([]);
  });

  it("zh-TW.json has no extra keys beyond en.json", () => {
    const extra = zhTWKeys.filter((k) => !enKeys.includes(k));
    expect(extra).toEqual([]);
  });

  it("no en.json values are empty strings", () => {
    const empties = enKeys.filter((k) => {
      const val = k.split(".").reduce((obj: unknown, key) => (obj as Record<string, unknown>)?.[key], en);
      return val === "";
    });
    expect(empties).toEqual([]);
  });

  it("no zh-CN.json values are empty strings", () => {
    const empties = zhCNKeys.filter((k) => {
      const val = k.split(".").reduce((obj: unknown, key) => (obj as Record<string, unknown>)?.[key], zhCN);
      return val === "";
    });
    expect(empties).toEqual([]);
  });

  it("no zh-TW.json values are empty strings", () => {
    const empties = zhTWKeys.filter((k) => {
      const val = k.split(".").reduce((obj: unknown, key) => (obj as Record<string, unknown>)?.[key], zhTW);
      return val === "";
    });
    expect(empties).toEqual([]);
  });

  it("interpolation placeholders match between en and zh-CN", () => {
    const interpolationRe = /\{\{(\w+)\}\}/g;
    for (const key of enKeys) {
      const enVal = key.split(".").reduce((obj: unknown, k) => (obj as Record<string, unknown>)?.[k], en) as string;
      const zhVal = key.split(".").reduce((obj: unknown, k) => (obj as Record<string, unknown>)?.[k], zhCN) as string;
      const enPlaceholders = [...(enVal?.matchAll(interpolationRe) ?? [])].map((m) => m[1]).sort();
      const zhPlaceholders = [...(zhVal?.matchAll(interpolationRe) ?? [])].map((m) => m[1]).sort();
      expect(zhPlaceholders, `Key "${key}" placeholder mismatch`).toEqual(enPlaceholders);
    }
  });

  it("interpolation placeholders match between en and zh-TW", () => {
    const interpolationRe = /\{\{(\w+)\}\}/g;
    for (const key of enKeys) {
      const enVal = key.split(".").reduce((obj: unknown, k) => (obj as Record<string, unknown>)?.[k], en) as string;
      const zhVal = key.split(".").reduce((obj: unknown, k) => (obj as Record<string, unknown>)?.[k], zhTW) as string;
      const enPlaceholders = [...(enVal?.matchAll(interpolationRe) ?? [])].map((m) => m[1]).sort();
      const zhPlaceholders = [...(zhVal?.matchAll(interpolationRe) ?? [])].map((m) => m[1]).sort();
      expect(zhPlaceholders, `Key "${key}" placeholder mismatch`).toEqual(enPlaceholders);
    }
  });
});

// === LanguageSwitcher Component Tests ===

describe("LanguageSwitcher", () => {
  const mockLS: Record<string, string> = {};
  beforeEach(async () => {
    Object.keys(mockLS).forEach((k) => delete mockLS[k]);
    vi.stubGlobal("localStorage", {
      getItem: vi.fn((key: string) => mockLS[key] ?? null),
      setItem: vi.fn((key: string, val: string) => { mockLS[key] = val; }),
      removeItem: vi.fn((key: string) => { delete mockLS[key]; }),
    });
    await i18n.changeLanguage("en");
  });

  afterEach(() => {
    cleanup();
  });

  function renderSwitcher(compact = false) {
    return render(
      <I18nextProvider i18n={i18n}>
        <LanguageSwitcher compact={compact} />
      </I18nextProvider>,
    );
  }

  it("renders a native select element", () => {
    const { container } = renderSwitcher();
    const select = container.querySelector("select");
    expect(select).toBeTruthy();
    expect(select?.getAttribute("data-testid")).toBe("language-switcher");
  });

  it("shows all 3 language options", () => {
    const { container } = renderSwitcher();
    const options = container.querySelectorAll("option");
    expect(options).toHaveLength(3);
    expect(options[0].value).toBe("en");
    expect(options[0].textContent).toBe("English");
    expect(options[1].value).toBe("zh-CN");
    expect(options[1].textContent).toBe("简体中文");
    expect(options[2].value).toBe("zh-TW");
    expect(options[2].textContent).toBe("繁體中文");
  });

  it("has accessible aria-label", () => {
    const { container } = renderSwitcher();
    const select = container.querySelector("select");
    expect(select?.getAttribute("aria-label")).toBe("Select language");
  });

  it("changing language updates i18n", () => {
    const { container } = renderSwitcher();
    const select = container.querySelector("select")!;
    fireEvent.change(select, { target: { value: "zh-CN" } });
    expect(i18n.language).toBe("zh-CN");
  });

  it("persists language choice to localStorage", () => {
    const { container } = renderSwitcher();
    const select = container.querySelector("select")!;
    fireEvent.change(select, { target: { value: "zh-TW" } });
    expect(localStorage.setItem).toHaveBeenCalledWith(STORAGE_KEY, "zh-TW");
  });

  it("applies compact styles when compact=true", () => {
    const { container } = renderSwitcher(true);
    const select = container.querySelector("select");
    expect(select?.className).toContain("min-h-[44px]");
  });

  it("applies standard styles when compact=false", () => {
    const { container } = renderSwitcher(false);
    const select = container.querySelector("select");
    expect(select?.className).toContain("min-h-[32px]");
  });

  it("handles localStorage error gracefully", () => {
    vi.stubGlobal("localStorage", {
      getItem: vi.fn(() => null),
      setItem: vi.fn(() => { throw new Error("quota exceeded"); }),
      removeItem: vi.fn(),
    });
    const { container } = renderSwitcher();
    const select = container.querySelector("select")!;
    // Should not throw
    expect(() => fireEvent.change(select, { target: { value: "zh-CN" } })).not.toThrow();
  });
});

// === Translation Key Spot-Checks ===

describe("translation key spot-checks", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("en");
  });

  it("translates app title", () => {
    expect(i18n.t("app.titleWithIcon")).toBe("⚔ Xiangqi Clash");
  });

  it("translates with interpolation", () => {
    expect(i18n.t("status.moveCount", { count: 42 })).toBe("Move 42");
    expect(i18n.t("gameOver.playerWins", { name: "Scholar" })).toBe("Scholar Wins!");
  });

  it("translates mood labels", () => {
    expect(i18n.t("mood.confident")).toBe("Confident");
    expect(i18n.t("mood.desperate")).toBe("Desperate");
  });

  it("translates Chinese correctly", async () => {
    await i18n.changeLanguage("zh-CN");
    expect(i18n.t("status.checkmate")).toBe("将杀！");
    expect(i18n.t("status.moveCount", { count: 10 })).toBe("第 10 步");
  });

  it("translates Traditional Chinese correctly", async () => {
    await i18n.changeLanguage("zh-TW");
    expect(i18n.t("status.checkmate")).toBe("將殺！");
    expect(i18n.t("commentary.title")).toBe("解說");
  });
});
