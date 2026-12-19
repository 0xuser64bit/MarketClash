import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ResultSlip, resultTitle } from "./result-slip";

const NAMES = ["F5v1…7fNU", "6NrX…raiV"] as const;

describe("resultTitle", () => {
  it.each([
    [{ status: "voided", winner: 255 }, 0, "Match voided"],
    [{ status: "finished", winner: 2 }, 0, "Draw"],
    [{ status: "finished", winner: 1 }, 1, "You won"],
    [{ status: "finished", winner: 1 }, 0, "You lost"],
    [{ status: "finished", winner: 1 }, null, "6NrX…raiV won"],
  ] as const)("%o from seat %s reads %s", (match, seat, title) => {
    expect(resultTitle(match, seat, NAMES)).toBe(title);
  });
});

describe("ResultSlip", () => {
  it("puts the viewer's line first and marks the winner", () => {
    render(
      <ResultSlip
        match={{ status: "finished", winner: 1, totals: [-5_500, 36_560] }}
        seat={1}
        names={NAMES}
      />,
    );
    expect(
      screen.getByRole("heading", { name: "You won" }),
    ).toBeInTheDocument();
    const [mine, theirs] = screen.getAllByRole("term");
    expect(mine).toHaveTextContent("YouWinner");
    expect(theirs).toHaveTextContent("F5v1…7fNU");
    const totals = screen.getAllByRole("definition");
    expect(totals[0]).toHaveTextContent("+$365.60");
    expect(totals[0]).toHaveClass("text-gain");
    expect(within(totals[1] as HTMLElement).getByText("−$55.00")).toHaveClass(
      "text-loss",
    );
  });

  it("shows no totals for a voided match", () => {
    render(
      <ResultSlip
        match={{ status: "voided", winner: 255, totals: [0, 0] }}
        seat={0}
        names={NAMES}
      />,
    );
    expect(screen.queryAllByRole("definition")).toHaveLength(0);
  });
});
