import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import NotFound from "./not-found";

describe("NotFound", () => {
  it("says the page does not exist and leads back to the lobby", () => {
    render(<NotFound />);
    expect(
      screen.getByRole("heading", { level: 1, name: "No such page." }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Go to the lobby" }),
    ).toHaveAttribute("href", "/play");
  });
});
