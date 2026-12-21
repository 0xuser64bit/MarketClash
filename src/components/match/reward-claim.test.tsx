import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { RewardClaim } from "./reward-claim";

describe("RewardClaim", () => {
  it("offers the claim at once while the result is still returning", () => {
    const onClaim = vi.fn();
    render(<RewardClaim stage="ready" returning onClaim={onClaim} />);
    expect(screen.getByText("One sealed card")).toBeInTheDocument();
    expect(screen.getByText("Legendary")).toBeInTheDocument();
    expect(screen.getByText("5%")).toBeInTheDocument();
    expect(screen.getByText(/You can claim now/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Claim reward card" }));
    expect(onClaim).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["finalizing", "Finalizing on Solana…", /Your wallet opens the moment/],
    ["claiming", "Claiming…", /Approve in your wallet/],
  ] as const)("disables the button while %s", (stage, label, status) => {
    render(<RewardClaim stage={stage} returning={false} onClaim={vi.fn()} />);
    expect(screen.getByRole("button", { name: label })).toBeDisabled();
    expect(screen.getByText(status)).toBeInTheDocument();
  });

  it("deals the minted card in place of the sealed one", () => {
    render(
      <RewardClaim
        stage="claimed"
        returning={false}
        card={{ asset: 0, rarity: 2 }}
        onClaim={vi.fn()}
      >
        <a href="/collection">Collection</a>
      </RewardClaim>,
    );
    expect(screen.getByText("Reward minted")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "SOL Epic" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: "SOL Epic card, 40× leverage" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
    expect(
      screen.getByRole("link", { name: "Collection" }),
    ).toBeInTheDocument();
  });

  it("still confirms a claim made elsewhere without knowing the card", () => {
    render(<RewardClaim stage="claimed" returning={false} onClaim={vi.fn()} />);
    expect(screen.getByText("Your reward card")).toBeInTheDocument();
  });
});
