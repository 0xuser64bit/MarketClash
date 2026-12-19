import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Wordmark } from "./wordmark";

describe("Wordmark", () => {
  it("keeps the name out of page translation", () => {
    render(<Wordmark />);
    expect(screen.getByText("Market Clash")).toHaveAttribute("translate", "no");
  });
});
