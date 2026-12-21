import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RoundDemo } from "./round-demo";

const advance = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });

afterEach(() => {
  vi.useRealTimers();
});

describe("RoundDemo", () => {
  it("scores the worked SOL long through the program's own math", () => {
    vi.useFakeTimers();
    render(<RoundDemo />);
    fireEvent.click(screen.getByRole("button", { name: "Lock in SOL long" }));
    // Sealed first, then the window draws, then the card flips back stamped.
    expect(screen.getByText("Move sealed")).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(800);
    });
    expect(screen.getByText(/Price window open/)).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(1600 + 900);
    });
    expect(screen.getByText("+$3,360.00")).toBeInTheDocument();
    expect(screen.getByText("Bull Run")).toBeInTheDocument();
  });

  it("shows a short stopped out at the card's stop-loss", () => {
    vi.useFakeTimers();
    render(<RoundDemo />);
    fireEvent.click(screen.getByRole("button", { name: /^BTC Common/ }));
    fireEvent.click(screen.getByRole("button", { name: /Short/ }));
    expect(
      screen.getByRole("button", { name: "Lock in BTC short" }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Lock in BTC short" }));
    advance(3_300);
    // −$840 before the Common stop-loss caps it at −$400.
    expect(screen.getByText("−$400.00")).toBeInTheDocument();
  });

  it("cannot change the call while the round is running", () => {
    vi.useFakeTimers();
    render(<RoundDemo />);
    fireEvent.click(screen.getByRole("button", { name: "Lock in SOL long" }));
    const short = screen.getByRole("button", { name: /Short/ });
    expect(short).toBeDisabled();
    advance(3_300);
    expect(short).toBeEnabled();
    fireEvent.click(short);
    expect(
      screen.getByRole("button", { name: "Lock in SOL short" }),
    ).toBeInTheDocument();
    expect(screen.getAllByText("—").length).toBeGreaterThanOrEqual(1);
  });
});
