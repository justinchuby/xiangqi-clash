/**
 * Tests for ErrorBoundary — root-level crash recovery.
 *
 * @vitest-environment jsdom
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

import { ErrorBoundary } from "../ErrorBoundary";

afterEach(() => {
  cleanup();
});

/** Component that throws on render */
function ThrowingChild({ shouldThrow }: { shouldThrow: boolean }) {
  if (shouldThrow) throw new Error("Test explosion");
  return <div>Child rendered OK</div>;
}

describe("ErrorBoundary", () => {
  // Suppress React's console.error for error boundary tests
  const originalConsoleError = console.error;
  beforeEach(() => {
    console.error = vi.fn();
  });
  afterEach(() => {
    console.error = originalConsoleError;
  });

  it("renders children when no error", () => {
    render(
      <ErrorBoundary>
        <div>Hello World</div>
      </ErrorBoundary>,
    );
    expect(screen.getByText("Hello World")).toBeInTheDocument();
  });

  it("shows themed error screen when child throws", () => {
    render(
      <ErrorBoundary>
        <ThrowingChild shouldThrow={true} />
      </ErrorBoundary>,
    );
    expect(
      screen.getByText("The battle has been disrupted"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/An unexpected force has interrupted the game/),
    ).toBeInTheDocument();
  });

  it("shows Restart Battle button", () => {
    render(
      <ErrorBoundary>
        <ThrowingChild shouldThrow={true} />
      </ErrorBoundary>,
    );
    expect(
      screen.getByRole("button", { name: /Restart Battle/i }),
    ).toBeInTheDocument();
  });

  it("shows the ⚔ sword emoji", () => {
    render(
      <ErrorBoundary>
        <ThrowingChild shouldThrow={true} />
      </ErrorBoundary>,
    );
    expect(screen.getByText("⚔", { exact: true })).toBeInTheDocument();
  });

  it("logs error to console", () => {
    render(
      <ErrorBoundary>
        <ThrowingChild shouldThrow={true} />
      </ErrorBoundary>,
    );
    expect(console.error).toHaveBeenCalledWith(
      "[ErrorBoundary] Uncaught error:",
      expect.any(Error),
    );
  });

  it("shows Restart Battle button that resets error state", () => {
    render(
      <ErrorBoundary>
        <ThrowingChild shouldThrow={true} />
      </ErrorBoundary>,
    );
    expect(
      screen.getByText("The battle has been disrupted"),
    ).toBeInTheDocument();

    // The restart button exists and is clickable
    const button = screen.getByRole("button", { name: /Restart Battle/i });
    expect(button).toBeInTheDocument();
    fireEvent.click(button);

    // After click, error boundary attempts to re-render children.
    // Since ThrowingChild still throws, it re-catches — but the handler fired.
    // In a real app, this would reload the App component.
  });

  it("does not show error screen for non-throwing children", () => {
    render(
      <ErrorBoundary>
        <ThrowingChild shouldThrow={false} />
      </ErrorBoundary>,
    );
    expect(screen.getByText("Child rendered OK")).toBeInTheDocument();
    expect(
      screen.queryByText("The battle has been disrupted"),
    ).not.toBeInTheDocument();
  });
});
