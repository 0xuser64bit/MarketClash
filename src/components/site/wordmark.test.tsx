import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MARK_PATH, Mark, Wordmark } from "./wordmark";

describe("Mark", () => {
  it("draws the price-line M over its tape in the current colour", () => {
    const { container } = render(<Mark className="size-8" />);
    const svg = container.querySelector("svg");
    expect(svg).toHaveAttribute("viewBox", "0 0 24 24");
    expect(svg).toHaveAttribute("aria-hidden", "true");
    expect(svg).toHaveAttribute("stroke", "currentColor");
    expect(svg).toHaveClass("size-8");
    expect(
      container.querySelector(`path[d="${MARK_PATH}"]`),
    ).toBeInTheDocument();
    expect(container.querySelectorAll("path")).toHaveLength(4);
  });
});

describe("Wordmark", () => {
  it("keeps the name out of page translation", () => {
    render(<Wordmark />);
    expect(screen.getByText("Market Clash")).toHaveAttribute("translate", "no");
  });
});
