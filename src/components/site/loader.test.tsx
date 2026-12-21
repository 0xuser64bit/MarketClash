import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Loader } from "./loader";
import { MARK_PATH } from "./wordmark";

describe("Loader", () => {
  it("announces its label and draws the mark", () => {
    const { container } = render(<Loader label="Loading players…" />);
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("Loading players…");
    expect(status).toHaveAttribute("aria-live", "polite");
    const svg = container.querySelector("svg");
    expect(svg).toHaveAttribute("aria-hidden", "true");
    expect(
      container.querySelector(`path[d="${MARK_PATH}"]`),
    ).toBeInTheDocument();
  });

  it("renders the stacked loading card with the serif name", () => {
    render(<Loader layout="stacked" name label="Setting up the arena…" />);
    expect(screen.getByText("Market Clash")).toHaveAttribute("translate", "no");
    expect(screen.getByText("Setting up the arena…")).toBeInTheDocument();
  });

  it("stays hidden from assistive technology when decorative", () => {
    const { container } = render(<Loader layout="stacked" name />);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(container.firstElementChild).toHaveAttribute("aria-hidden", "true");
    expect(container.firstElementChild).not.toHaveAttribute("aria-live");
  });
});
