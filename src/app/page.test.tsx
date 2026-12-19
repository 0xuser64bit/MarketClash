import { render, screen, within } from "@testing-library/react";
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
      screen.getByRole("link", { name: "Play on devnet" }),
    ).toHaveAttribute("href", "/play");
  });

  it("walks through a round, the score, the cards and the proof", () => {
    render(<HomePage />);
    for (const name of [
      "Call it, watch it, see it scored.",
      "PnL is price move times leverage.",
      "Rarer cards hit harder and stop out sooner.",
      "Decided onchain, not by this page.",
    ])
      expect(
        screen.getByRole("heading", { level: 2, name }),
      ).toBeInTheDocument();
  });

  it("scores its worked examples with the program's rules", () => {
    render(<HomePage />);
    const long = screen.getByRole("article", { name: "Round 1 example" });
    // +0.42% × 40× on $10,000 = +$1,680, doubled by Bull Run.
    expect(within(long).getByText("+$1,680.00")).toBeInTheDocument();
    expect(within(long).getByText("+$3,360.00")).toBeInTheDocument();
    const short = screen.getByRole("article", { name: "Round 2 example" });
    // −0.42% × 20× = −$840, stopped out at the Common stop-loss.
    expect(within(short).getByText("−$840.00")).toBeInTheDocument();
    expect(within(short).getByText("−$400.00")).toBeInTheDocument();
  });

  it("shows every grade of a card with its stats", () => {
    render(<HomePage />);
    for (const name of ["Common", "Rare", "Epic", "Legendary"])
      expect(
        screen.getByRole("img", { name: new RegExp(`^SOL ${name} card`) }),
      ).toBeInTheDocument();
  });
});
