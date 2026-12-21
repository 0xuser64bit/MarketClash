import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import HomePage from "./page";

// The live islands read chain data; this test covers the static page.
vi.mock("@/components/landing/live-ticker", () => ({ LiveTicker: () => null }));
vi.mock("@/components/landing/network-stats", () => ({
  NetworkStats: () => null,
}));

describe("HomePage", () => {
  it("states the game in its heading and leads to the lobby", () => {
    render(<HomePage />);
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Two players. Three calls. One live market.",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Play on devnet/ }),
    ).toHaveAttribute("href", "/play");
    expect(
      screen.getByRole("link", { name: /Claim your starter deck/ }),
    ).toHaveAttribute("href", "/play");
  });

  it("walks through a round, the cards and the proof", () => {
    render(<HomePage />);
    expect(
      screen.getByRole("heading", {
        level: 2,
        name: /Call it\. Watch it\. See it scored\./,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        level: 2,
        name: "Rarer cards hit harder, and stop out sooner.",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        level: 2,
        name: /Decided by the program, not by this page\./,
      }),
    ).toBeInTheDocument();
  });

  it("shows every printing grade and updates the ledger when one is chosen", () => {
    const { container } = render(<HomePage />);
    const cards = screen.getByRole("region", {
      name: "Rarer cards hit harder, and stop out sooner.",
    });
    for (const path of [
      "sol-common.svg",
      "sol-rare.svg",
      "sol-epic.svg",
      "sol-legendary.svg",
    ])
      expect(cards.querySelector(`img[src="/cards/${path}"]`)).not.toBeNull();

    expect(within(cards).getByText("50×")).toBeInTheDocument();

    fireEvent.click(within(cards).getByRole("button", { name: "Common" }));
    expect(within(cards).getByText("20×")).toBeInTheDocument();
    expect(within(cards).getByText("$400")).toBeInTheDocument();
    expect(within(cards).getByText("50%")).toBeInTheDocument();
    expect(container.querySelectorAll("img").length).toBeGreaterThan(3);
  });

  it("offers a real worked round on the program's rules", () => {
    render(<HomePage />);
    expect(
      screen.getByRole("button", { name: /^SOL Epic, 40× leverage$/ }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByRole("button", { name: "Lock in SOL long" }),
    ).toBeEnabled();
  });
});
