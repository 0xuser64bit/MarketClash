import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Loader, Reading } from "./loader";
import { MARK_PATH } from "./wordmark";

describe("Loader", () => {
  it("announces its label to assistive tech without visible copy", () => {
    const { container } = render(<Loader label="Loading players…" />);
    const status = screen.getByRole("status");
    expect(status).toHaveAttribute("aria-live", "polite");
    expect(screen.getByText("Loading players…")).toHaveClass("sr-only");
    const svg = container.querySelector("svg");
    expect(svg).toHaveAttribute("aria-hidden", "true");
    expect(
      container.querySelector(`path[d="${MARK_PATH}"]`),
    ).toBeInTheDocument();
  });

  it("draws the wide mark with no wordmark around it", () => {
    render(<Loader label="Setting up the arena…" />);
    expect(screen.getByText("Setting up the arena…")).toHaveClass("sr-only");
    expect(screen.queryByText("Market Clash")).not.toBeInTheDocument();
  });

  it("stays hidden from assistive technology when decorative", () => {
    const { container } = render(<Loader />);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(container.firstElementChild).toHaveAttribute("aria-hidden", "true");
    expect(container.firstElementChild).not.toHaveAttribute("aria-live");
  });
});

describe("Reading", () => {
  it("shows the label visibly, without the mark", () => {
    const { container } = render(<Reading label="Reading Solana…" />);
    const status = screen.getByRole("status");
    expect(status).toHaveAttribute("aria-live", "polite");
    expect(screen.getByText("Reading Solana…")).toBeVisible();
    expect(container.querySelector("svg")).not.toBeInTheDocument();
  });
});
