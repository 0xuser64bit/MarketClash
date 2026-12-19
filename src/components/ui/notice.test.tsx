import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Notice } from "./notice";

describe("Notice", () => {
  it("announces errors only", () => {
    const { rerender } = render(<Notice tone="error">Failed</Notice>);
    expect(screen.getByRole("alert")).toHaveTextContent("Failed");

    rerender(<Notice tone="attention">Low balance</Notice>);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows a title, the message and its actions", () => {
    render(
      <Notice
        title="Your devnet balance is low"
        actions={<button type="button">Get 1 devnet SOL</button>}
      >
        Matches need a little for fees.
      </Notice>,
    );
    expect(screen.getByText("Your devnet balance is low")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Get 1 devnet SOL" }),
    ).toBeInTheDocument();
  });
});
