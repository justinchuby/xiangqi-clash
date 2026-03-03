import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import LanguageDetector from "i18next-browser-languagedetector";

import en from "./locales/en.json";

// Chinese locales lazy-loaded on demand via backend plugin (saves ~12KB from main bundle)
type LocaleData = Record<string, unknown>;
const lazyLocales: Record<string, () => Promise<{ default: LocaleData }>> = {
  "zh-CN": () => import("./locales/zh-CN.json"),
  "zh-TW": () => import("./locales/zh-TW.json"),
};

// Minimal i18next backend — dynamic import for non-English locales.
// changeLanguage() awaits the backend read, so translations are ready before re-render.
const LazyLocaleBackend = {
  type: "backend" as const,
  init() {},
  read(
    language: string,
    _namespace: string,
    callback: (err: Error | null, data: LocaleData | false) => void,
  ) {
    const loader = lazyLocales[language];
    if (!loader) {
      callback(null, false);
      return;
    }
    loader()
      .then((mod) => callback(null, mod.default))
      .catch((err: unknown) => callback(err instanceof Error ? err : new Error(String(err)), false));
  },
};

export const SUPPORTED_LANGUAGES = [
  { code: "en", label: "English" },
  { code: "zh-CN", label: "简体中文" },
  { code: "zh-TW", label: "繁體中文" },
] as const;

export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number]["code"];

const STORAGE_KEY = "xiangqi-clash-lang";

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .use(LazyLocaleBackend)
  .init({
    resources: {
      en: { translation: en },
    },
    partialBundledLanguages: true,
    fallbackLng: "en",
    interpolation: {
      escapeValue: false, // React already escapes
    },
    detection: {
      order: ["localStorage", "navigator"],
      lookupLocalStorage: STORAGE_KEY,
      caches: ["localStorage"],
    },
  });

export { STORAGE_KEY };
export default i18n;
