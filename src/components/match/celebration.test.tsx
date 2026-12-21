import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Celebration, pieces } from "./celebration";

describe("pieces", () => {
  it("is deterministic per match", () => {
    expect(pieces("match-a", "win")).toEqual(pieces("match-a", "win"));
    expect(pieces("match-a", "win")).not.toEqual(pieces("match-b", "win"));
  });

  it("rains scraps for a win and slim ticks for a loss", () => {
    const win = pieces("match-a", "win");
    const loss = pieces("match-a", "loss");
    expect(win.length).toBeGreaterThan(loss.length);
    expect(win.every((p) => !p.slim)).toBe(true);
    expect(loss.every((p) => p.slim)).toBe(true);
    for (const p of [...win, ...loss]) {
      expect(p.left).toBeGreaterThanOrEqual(0);
      expect(p.left).toBeLessThanOrEqual(100);
      expect(p.duration).toBeGreaterThan(0);
    }
  });
});

describe("Celebration", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("plays once over the room for a win, then leaves", () => {
    render(<Celebration outcome="win" seedKey="match-a" />);
    const field = screen.getByTestId("celebration");
    expect(field).toHaveAttribute("aria-hidden", "true");
    expect(field.children.length).toBe(72);
    act(() => {
      vi.advanceTimersByTime(6_400);
    });
    expect(screen.queryByTestId("celebration")).toBeNull();
  });

  it("rains for a loss and stays quiet for a draw or a void", () => {
    const { rerender } = render(
      <Celebration outcome="loss" seedKey="match-a" />,
    );
    expect(screen.getByTestId("celebration").children.length).toBe(42);
    rerender(<Celebration outcome="draw" seedKey="match-a" />);
    expect(screen.queryByTestId("celebration")).toBeNull();
    rerender(<Celebration outcome="voided" seedKey="match-a" />);
    expect(screen.queryByTestId("celebration")).toBeNull();
  });
});
