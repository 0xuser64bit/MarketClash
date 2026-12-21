import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Button, buttonClass } from "./button";

describe("Button", () => {
  it("is a solid ink primary button of the default size unless told otherwise", () => {
    render(<Button>Create match</Button>);
    const button = screen.getByRole("button", { name: "Create match" });
    expect(button).toHaveAttribute("type", "button");
    expect(button.className).toContain("bg-action");
    expect(button.className).toContain("h-10");
  });

  it("applies the variant, size and extra classes", () => {
    const classes = buttonClass("danger", "w-full", "lg");
    expect(classes).toContain("text-loss");
    expect(classes).toContain("h-12");
    expect(classes).toContain("w-full");
    expect(buttonClass("quiet", "", "sm")).toContain("h-8");
  });

  it("gives every variant a pressed state, the only press feedback on touch", () => {
    for (const variant of [
      "primary",
      "inverse",
      "secondary",
      "quiet",
      "danger",
    ] as const)
      expect(buttonClass(variant)).toMatch(/\bactive:bg-/);
  });

  it("can submit a form", () => {
    render(<Button type="submit">Go</Button>);
    expect(screen.getByRole("button", { name: "Go" })).toHaveAttribute(
      "type",
      "submit",
    );
  });
});
