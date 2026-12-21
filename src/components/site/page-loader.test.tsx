import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PageGate, PageLoader, Splash } from "./page-loader";

describe("PageLoader", () => {
  it("renders a full-page status with only the mark", () => {
    const { container } = render(<PageLoader label="Loading…" />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading…");
    expect(screen.getByText("Loading…")).toHaveClass("sr-only");
    expect(container.firstElementChild).not.toHaveAttribute("aria-hidden");
    expect(container.querySelector("svg")).toBeInTheDocument();
  });

  it("becomes decorative while leaving", () => {
    const { container } = render(<PageLoader leaving />);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(container.firstElementChild).toHaveAttribute("aria-hidden", "true");
  });
});

describe("PageGate", () => {
  it("centres the page loader in a sized content area", () => {
    render(<PageGate label="Finding the match on Solana…" />);
    expect(screen.getByRole("status")).toHaveTextContent(
      "Finding the match on Solana…",
    );
  });
});

describe("Splash", () => {
  it("shows only the mark and stays out of the accessibility tree", () => {
    const { container } = render(<Splash />);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(container.firstElementChild).toHaveAttribute("aria-hidden", "true");
    expect(container.querySelector("svg")).toBeInTheDocument();
    expect(container).not.toHaveTextContent(/\S/);
  });
});
