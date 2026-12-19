import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import HomePage from "./page";

// The live islands read chain data; this test covers the static page.
vi.mock("@/components/landing/live-ticker", () => ({ LiveTicker: () => null }));
vi.mock("@/components/landing/network-stats", () => ({
  NetworkStats: () => null,
}));

describe("HomePage", () => {
  it("renders the product name as the page heading", () => {
    render(<HomePage />);

    expect(
      screen.getByRole("heading", { level: 1, name: "Market Clash" }),
    ).toBeInTheDocument();
  });

  it("explains a match and links to play", () => {
    render(<HomePage />);

    expect(
      screen.getByRole("heading", { name: "How a match works" }),
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole("link", { name: /play free on devnet/i })[0],
    ).toHaveAttribute("href", "/play");
  });
});
