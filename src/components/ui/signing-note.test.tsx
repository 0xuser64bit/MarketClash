import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SigningNote } from "./signing-note";

describe("SigningNote", () => {
  it("states the cluster, the fee payer and the effect, in that order", () => {
    render(<SigningNote payer="F5v1…7fNU" effect="Creates the match." />);
    const note = screen.getByText(/Fee payer/).closest("p");
    expect(note?.textContent).toBe(
      "Devnet · Fee payer F5v1…7fNU · Creates the match.",
    );
  });
});
