import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Sparkline } from "./sparkline";

const path = (container: HTMLElement) =>
  container.querySelector("path")?.getAttribute("d") ?? null;

describe("Sparkline", () => {
  it("draws nothing until there are two points", () => {
    const { container } = render(<Sparkline points={[1]} color="#fff" />);
    expect(path(container)).toBeNull();
  });

  it("spans the box, highest point at the top", () => {
    const { container } = render(
      <Sparkline points={[0, 10]} color="#fff" width={10} height={10} />,
    );
    expect(path(container)).toBe("M0.0 8.5L10.0 1.5");
  });

  it("keeps a flat series on the middle line", () => {
    const { container } = render(
      <Sparkline points={[5, 5]} color="#fff" width={10} height={10} />,
    );
    expect(path(container)).toBe("M0.0 5.0L10.0 5.0");
  });
});
