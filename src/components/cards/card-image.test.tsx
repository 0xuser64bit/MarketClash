import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CardImage } from "./card-image";

describe("CardImage", () => {
  it("names the asset, grade and leverage", () => {
    render(<CardImage assetIndex={0} rarityIndex={2} width={100} />);
    const img = screen.getByRole("img", {
      name: "SOL Epic card, 40× leverage",
    });
    expect(img).toHaveAttribute("src", "/cards/sol-epic.svg");
    expect(img).toHaveAttribute("loading", "eager");
  });

  it("stays silent when text next to it already names the card", () => {
    const { container } = render(
      <CardImage assetIndex={1} rarityIndex={0} width={100} decorative />,
    );
    expect(container.querySelector("img")).toHaveAttribute("alt", "");
  });
});
