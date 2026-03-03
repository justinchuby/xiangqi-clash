/**
 * @vitest-environment jsdom
 *
 * Phase 18 — PWA: InstallPrompt, OfflineIndicator, manifest, meta tags.
 *
 * Covers all 7 scope items:
 * 1. PWA manifest structure
 * 2. Service worker config (vite-plugin-pwa)
 * 3. App icons exist
 * 4. Install prompt (beforeinstallprompt, 7-day cooldown, hide during gameplay)
 * 5. iOS meta tags
 * 6. Offline fallback + indicator
 * 7. Landscape orientation handling
 */

import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, cleanup, fireEvent, act } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import * as fs from "fs";
import * as path from "path";
import {
  InstallPrompt,
  isDismissedRecently,
  saveDismissal,
  INSTALL_DISMISS_KEY,
  DISMISS_COOLDOWN_MS,
  SHOW_DELAY_MS,
} from "../InstallPrompt";
import { OfflineIndicator, useOnlineStatus } from "../OfflineIndicator";
import { renderHook, act as hookAct } from "@testing-library/react";

// === Mock localStorage ===

function createMockStorage(): Storage {
  const store = new Map<string, string>();
  return {
    getItem: vi.fn((key: string) => store.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => store.set(key, value)),
    removeItem: vi.fn((key: string) => store.delete(key)),
    clear: vi.fn(() => store.clear()),
    get length() { return store.size; },
    key: vi.fn(() => null),
  };
}

let mockLS: Storage;

function setupLS() {
  mockLS = createMockStorage();
  vi.stubGlobal("localStorage", mockLS);
}

beforeEach(() => {
  vi.useFakeTimers();
  setupLS();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// === Manifest Tests (SC#25) ===

describe("PWA manifest", () => {
  const manifestPath = path.resolve(__dirname, "../../../public/manifest.json");

  it("manifest.json exists", () => {
    expect(fs.existsSync(manifestPath)).toBe(true);
  });

  it("has correct name and short_name", () => {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));
    expect(manifest.name).toContain("Xiangqi Clash");
    expect(manifest.short_name).toBe("Xiangqi Clash");
  });

  it("has display: standalone", () => {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));
    expect(manifest.display).toBe("standalone");
  });

  it("has correct theme and background colors", () => {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));
    expect(manifest.theme_color).toBe("#0F1117");
    expect(manifest.background_color).toBe("#0F1117");
  });

  it("has start_url /", () => {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));
    expect(manifest.start_url).toBe("/");
  });

  it("has 3 icons (192, 512, maskable)", () => {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));
    expect(manifest.icons).toHaveLength(3);
    const sizes = manifest.icons.map((i: { sizes: string }) => i.sizes);
    expect(sizes).toContain("192x192");
    expect(sizes).toContain("512x512");
  });

  it("has maskable icon with purpose", () => {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));
    const maskable = manifest.icons.find((i: { purpose?: string }) => i.purpose === "maskable");
    expect(maskable).toBeDefined();
    expect(maskable.sizes).toBe("512x512");
  });

  it("has orientation: any (landscape support)", () => {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));
    expect(manifest.orientation).toBe("any");
  });

  it("has games category", () => {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));
    expect(manifest.categories).toContain("games");
  });
});

// === Icon Files (SC#27) ===

describe("PWA icons", () => {
  const iconsDir = path.resolve(__dirname, "../../../public/icons");

  it("icon-192.svg exists", () => {
    expect(fs.existsSync(path.join(iconsDir, "icon-192.svg"))).toBe(true);
  });

  it("icon-512.svg exists", () => {
    expect(fs.existsSync(path.join(iconsDir, "icon-512.svg"))).toBe(true);
  });

  it("icon-maskable-512.svg exists", () => {
    expect(fs.existsSync(path.join(iconsDir, "icon-maskable-512.svg"))).toBe(true);
  });

  it("192 icon contains 將 character", () => {
    const content = fs.readFileSync(path.join(iconsDir, "icon-192.svg"), "utf-8");
    expect(content).toContain("將");
  });

  it("512 icon contains 將 character", () => {
    const content = fs.readFileSync(path.join(iconsDir, "icon-512.svg"), "utf-8");
    expect(content).toContain("將");
  });

  it("maskable icon has safe zone design", () => {
    const content = fs.readFileSync(path.join(iconsDir, "icon-maskable-512.svg"), "utf-8");
    expect(content).toContain("將");
    // Maskable icon should have content within safe zone (80% = r~200)
    expect(content.toLowerCase()).toContain("maskable");
  });

  it("icons use gold color (#FBBF24) on dark background (#0F1117)", () => {
    const content = fs.readFileSync(path.join(iconsDir, "icon-192.svg"), "utf-8");
    expect(content).toContain("#FBBF24");
    expect(content).toContain("#0F1117");
  });
});

// === iOS Meta Tags (SC#25) ===

describe("iOS meta tags", () => {
  const htmlPath = path.resolve(__dirname, "../../../index.html");
  const html = fs.readFileSync(htmlPath, "utf-8");

  it("has apple-mobile-web-app-capable meta tag", () => {
    expect(html).toContain('apple-mobile-web-app-capable');
    expect(html).toContain('content="yes"');
  });

  it("has apple-mobile-web-app-status-bar-style meta tag", () => {
    expect(html).toContain('apple-mobile-web-app-status-bar-style');
    expect(html).toContain('black-translucent');
  });

  it("has apple-touch-icon link", () => {
    expect(html).toContain('apple-touch-icon');
  });

  it("has manifest link", () => {
    expect(html).toContain('rel="manifest"');
    expect(html).toContain('manifest.json');
  });

  it("has theme-color meta tag", () => {
    expect(html).toContain('name="theme-color"');
    expect(html).toContain('#0F1117');
  });
});

// === Offline Fallback (SC#29) ===

describe("Offline fallback page", () => {
  const offlinePath = path.resolve(__dirname, "../../../public/offline.html");

  it("offline.html exists", () => {
    expect(fs.existsSync(offlinePath)).toBe(true);
  });

  it("contains offline message", () => {
    const content = fs.readFileSync(offlinePath, "utf-8");
    expect(content).toContain("Xiangqi Clash is offline");
  });

  it("has retry button", () => {
    const content = fs.readFileSync(offlinePath, "utf-8");
    expect(content).toContain("Try Again");
  });

  it("uses dark theme colors", () => {
    const content = fs.readFileSync(offlinePath, "utf-8");
    expect(content).toContain("#0F1117");
  });
});

// === InstallPrompt dismiss helpers ===

describe("InstallPrompt dismiss logic", () => {
  it("isDismissedRecently returns false initially", () => {
    expect(isDismissedRecently()).toBe(false);
  });

  it("isDismissedRecently returns true after saveDismissal", () => {
    saveDismissal();
    expect(isDismissedRecently()).toBe(true);
  });

  it("isDismissedRecently returns false after cooldown expires", () => {
    // Set dismissal timestamp in the past beyond cooldown
    mockLS.setItem(INSTALL_DISMISS_KEY, String(Date.now() - DISMISS_COOLDOWN_MS - 1000));
    expect(isDismissedRecently()).toBe(false);
  });

  it("isDismissedRecently handles invalid timestamp", () => {
    mockLS.setItem(INSTALL_DISMISS_KEY, "not-a-number");
    expect(isDismissedRecently()).toBe(false);
  });

  it("isDismissedRecently handles localStorage errors", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => { throw new Error("no access"); },
      setItem: vi.fn(), removeItem: vi.fn(), clear: vi.fn(),
      length: 0, key: vi.fn(),
    });
    expect(isDismissedRecently()).toBe(false);
  });

  it("saveDismissal stores current timestamp", () => {
    const now = Date.now();
    saveDismissal();
    const stored = parseInt(String((mockLS.setItem as ReturnType<typeof vi.fn>).mock.calls[0]?.[1]), 10);
    expect(Math.abs(stored - now)).toBeLessThan(100);
  });

  it("DISMISS_COOLDOWN_MS is 7 days", () => {
    expect(DISMISS_COOLDOWN_MS).toBe(7 * 24 * 60 * 60 * 1000);
  });
});

// === InstallPrompt component ===

describe("InstallPrompt component", () => {
  it("does NOT render without beforeinstallprompt event", () => {
    render(<InstallPrompt />);
    expect(screen.queryByTestId("install-prompt")).not.toBeInTheDocument();
  });

  it("renders after beforeinstallprompt + delay", () => {
    render(<InstallPrompt />);

    // Simulate beforeinstallprompt
    const event = new Event("beforeinstallprompt", { cancelable: true });
    Object.assign(event, {
      prompt: vi.fn().mockResolvedValue(undefined),
      userChoice: Promise.resolve({ outcome: "dismissed" }),
    });

    act(() => {
      window.dispatchEvent(event);
    });

    // Not visible yet (3s delay)
    expect(screen.queryByTestId("install-prompt")).not.toBeInTheDocument();

    // Advance past SHOW_DELAY_MS
    act(() => {
      vi.advanceTimersByTime(SHOW_DELAY_MS + 100);
    });

    expect(screen.getByTestId("install-prompt")).toBeInTheDocument();
  });

  it("hides during gameplay", () => {
    render(<InstallPrompt isPlaying={true} />);

    const event = new Event("beforeinstallprompt", { cancelable: true });
    Object.assign(event, {
      prompt: vi.fn().mockResolvedValue(undefined),
      userChoice: Promise.resolve({ outcome: "dismissed" }),
    });
    act(() => { window.dispatchEvent(event); });
    act(() => { vi.advanceTimersByTime(SHOW_DELAY_MS + 100); });

    // Should NOT show during gameplay
    expect(screen.queryByTestId("install-prompt")).not.toBeInTheDocument();
  });

  it("dismiss button saves cooldown and hides banner", () => {
    render(<InstallPrompt />);

    const event = new Event("beforeinstallprompt", { cancelable: true });
    Object.assign(event, {
      prompt: vi.fn().mockResolvedValue(undefined),
      userChoice: Promise.resolve({ outcome: "dismissed" }),
    });
    act(() => { window.dispatchEvent(event); });
    act(() => { vi.advanceTimersByTime(SHOW_DELAY_MS + 100); });

    const dismissBtn = screen.getByTestId("install-dismiss");
    fireEvent.click(dismissBtn);

    expect(screen.queryByTestId("install-prompt")).not.toBeInTheDocument();
    expect(mockLS.setItem).toHaveBeenCalledWith(
      INSTALL_DISMISS_KEY,
      expect.any(String),
    );
  });

  it("does NOT show if recently dismissed", () => {
    saveDismissal(); // Within 7-day cooldown

    render(<InstallPrompt />);

    const event = new Event("beforeinstallprompt", { cancelable: true });
    Object.assign(event, {
      prompt: vi.fn().mockResolvedValue(undefined),
      userChoice: Promise.resolve({ outcome: "dismissed" }),
    });
    act(() => { window.dispatchEvent(event); });
    act(() => { vi.advanceTimersByTime(SHOW_DELAY_MS + 100); });

    expect(screen.queryByTestId("install-prompt")).not.toBeInTheDocument();
  });

  it("has install button and dismiss button", () => {
    render(<InstallPrompt />);

    const event = new Event("beforeinstallprompt", { cancelable: true });
    Object.assign(event, {
      prompt: vi.fn().mockResolvedValue(undefined),
      userChoice: Promise.resolve({ outcome: "dismissed" }),
    });
    act(() => { window.dispatchEvent(event); });
    act(() => { vi.advanceTimersByTime(SHOW_DELAY_MS + 100); });

    expect(screen.getByTestId("install-button")).toBeInTheDocument();
    expect(screen.getByTestId("install-dismiss")).toBeInTheDocument();
  });

  it("has accessible role and label", () => {
    render(<InstallPrompt />);

    const event = new Event("beforeinstallprompt", { cancelable: true });
    Object.assign(event, {
      prompt: vi.fn().mockResolvedValue(undefined),
      userChoice: Promise.resolve({ outcome: "dismissed" }),
    });
    act(() => { window.dispatchEvent(event); });
    act(() => { vi.advanceTimersByTime(SHOW_DELAY_MS + 100); });

    const banner = screen.getByTestId("install-prompt");
    expect(banner).toHaveAttribute("role", "banner");
    expect(banner).toHaveAttribute("aria-label", "Install app prompt");
  });
});

// === OfflineIndicator ===

describe("OfflineIndicator", () => {
  it("does NOT render when online", () => {
    render(<OfflineIndicator isOnline={true} />);
    expect(screen.queryByTestId("offline-indicator")).not.toBeInTheDocument();
  });

  it("renders when offline", () => {
    render(<OfflineIndicator isOnline={false} />);
    expect(screen.getByTestId("offline-indicator")).toBeInTheDocument();
  });

  it("shows offline message", () => {
    render(<OfflineIndicator isOnline={false} />);
    expect(screen.getByTestId("offline-indicator").textContent).toContain("Offline");
    expect(screen.getByTestId("offline-indicator").textContent).toContain("some features unavailable");
  });

  it("has pointer-events none (non-blocking)", () => {
    render(<OfflineIndicator isOnline={false} />);
    const indicator = screen.getByTestId("offline-indicator");
    expect(indicator.classList.contains("pointer-events-none")).toBe(true);
  });

  it("has accessible role=status and aria-live", () => {
    render(<OfflineIndicator isOnline={false} />);
    const indicator = screen.getByTestId("offline-indicator");
    expect(indicator).toHaveAttribute("role", "status");
    expect(indicator).toHaveAttribute("aria-live", "polite");
  });
});

// === useOnlineStatus hook ===

describe("useOnlineStatus hook", () => {
  it("returns true when navigator.onLine is true", () => {
    Object.defineProperty(navigator, "onLine", { value: true, writable: true, configurable: true });
    const { result } = renderHook(() => useOnlineStatus());
    expect(result.current).toBe(true);
  });

  it("responds to offline event", () => {
    Object.defineProperty(navigator, "onLine", { value: true, writable: true, configurable: true });
    const { result } = renderHook(() => useOnlineStatus());

    hookAct(() => {
      window.dispatchEvent(new Event("offline"));
    });

    expect(result.current).toBe(false);
  });

  it("responds to online event", () => {
    Object.defineProperty(navigator, "onLine", { value: false, writable: true, configurable: true });
    const { result } = renderHook(() => useOnlineStatus());

    hookAct(() => {
      window.dispatchEvent(new Event("online"));
    });

    expect(result.current).toBe(true);
  });
});

// === Vite PWA config ===

describe("Vite PWA configuration", () => {
  const configPath = path.resolve(__dirname, "../../../vite.config.ts");

  it("vite.config.ts imports VitePWA", () => {
    const content = fs.readFileSync(configPath, "utf-8");
    expect(content).toContain("VitePWA");
    expect(content).toContain("vite-plugin-pwa");
  });

  it("configures workbox with glob patterns", () => {
    const content = fs.readFileSync(configPath, "utf-8");
    expect(content).toContain("globPatterns");
  });

  it("excludes API calls from caching (NetworkOnly)", () => {
    const content = fs.readFileSync(configPath, "utf-8");
    expect(content).toContain("NetworkOnly");
    expect(content).toContain("api");
  });

  it("caches Google Fonts (CacheFirst)", () => {
    const content = fs.readFileSync(configPath, "utf-8");
    expect(content).toContain("CacheFirst");
    expect(content).toContain("google-fonts");
  });
});

// === CSS animations ===

describe("PWA CSS animations", () => {
  const cssPath = path.resolve(__dirname, "../../index.css");

  it("has install-slide-up keyframe", () => {
    const content = fs.readFileSync(cssPath, "utf-8");
    expect(content).toContain("install-slide-up");
    expect(content).toContain("translateY(100%)");
  });

  it("has install-slide-down keyframe", () => {
    const content = fs.readFileSync(cssPath, "utf-8");
    expect(content).toContain("install-slide-down");
    expect(content).toContain("translateY(-100%)");
  });
});
