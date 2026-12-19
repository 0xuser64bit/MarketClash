import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { activeHref } from "./nav";
import { NavList } from "./nav-links";

describe("activeHref", () => {
  it.each([
    ["/play", "/play"],
    ["/collection", "/collection"],
    ["/leaderboard", "/leaderboard"],
    ["/match/4nNJFrkYV8o1G5kxsFwd6kyqJoVi4Aex878jHGCMq92w", "/play"],
    ["/collection/", "/collection"],
    ["/playground", null],
    ["/", null],
    [null, null],
  ])("marks %s as %s", (pathname, expected) => {
    expect(activeHref(pathname)).toBe(expected);
  });
});

describe("NavList", () => {
  it("marks only the current section as the current page", () => {
    render(<NavList pathname="/collection" layout="bar" />);
    expect(screen.getByRole("link", { name: "Collection" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("link", { name: "Play" })).not.toHaveAttribute(
      "aria-current",
    );
  });
});
