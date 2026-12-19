import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PROGRAM_ID } from "@/chain/program";
import { REPO_URL } from "@/lib/site";
import { SiteFooter } from "./site-footer";

describe("SiteFooter", () => {
  it("links every section, the program and the source", () => {
    render(<SiteFooter />);
    const nav = screen.getByRole("navigation", { name: "Footer" });
    expect(
      within(nav)
        .getAllByRole("link")
        .map((link) => link.getAttribute("href")),
    ).toEqual(["/play", "/collection", "/leaderboard"]);
    const program = screen.getByTitle(PROGRAM_ID.toBase58());
    expect(program.getAttribute("href")).toContain(PROGRAM_ID.toBase58());
    expect(screen.getByRole("link", { name: "GitHub ↗" })).toHaveAttribute(
      "href",
      REPO_URL,
    );
  });
});
