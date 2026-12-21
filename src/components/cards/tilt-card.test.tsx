import { fireEvent, render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TiltCard } from "./tilt-card";

function renderCard() {
  const { container } = render(
    <TiltCard>
      <p>SOL Common</p>
    </TiltCard>,
  );
  const stage = container.firstElementChild as HTMLElement;
  const card = stage.firstElementChild as HTMLElement;
  // jsdom has no layout; give the stage a box.
  stage.getBoundingClientRect = () =>
    ({
      left: 0,
      top: 0,
      width: 100,
      height: 140,
    }) as DOMRect;
  return { stage, card };
}

describe("TiltCard", () => {
  it("tips towards the pointer and settles when it leaves", () => {
    const { stage, card } = renderCard();
    expect(card.style.transform).toBe("");

    fireEvent.pointerMove(stage, { clientX: 100, clientY: 0 });
    expect(card.style.transform).toContain("rotateY(10deg)");
    expect(card.style.transform).toContain("rotateX(10deg)");

    fireEvent.pointerMove(stage, { clientX: 0, clientY: 140 });
    expect(card.style.transform).toContain("rotateY(-10deg)");
    expect(card.style.transform).toContain("rotateX(-10deg)");

    fireEvent.pointerLeave(stage);
    expect(card.style.transform).toBe("");
  });

  it("moves the sheen with the light", () => {
    const { stage, card } = renderCard();
    const sheen = card.querySelector("span[aria-hidden]") as HTMLElement;
    fireEvent.pointerMove(stage, { clientX: 25, clientY: 70 });
    expect(sheen.style.getPropertyValue("--gx")).toBe("25%");
    expect(sheen.style.getPropertyValue("--gy")).toBe("50%");
  });
});
