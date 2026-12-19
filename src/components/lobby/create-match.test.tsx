import { Keypair } from "@solana/web3.js";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CreateMatch } from "./create-match";

// The form's chain calls are out of scope here; only what it shows is under test.
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/components/hooks/use-chain", () => ({
  useProgram: () => ({}),
  useSigner: () => null,
  useConfig: () => ({ data: undefined }),
  requireSigner: vi.fn(),
}));
vi.mock("@/chain/connections", () => ({
  baseConnection: vi.fn(),
  nearestValidator: () => new Promise(() => {}),
}));
vi.mock("@/chain/lobby", () => ({ createMatch: vi.fn() }));

describe("CreateMatch", () => {
  it("asks for the invited wallet with a named, prompting field and checks it", () => {
    render(<CreateMatch cards={[]} />);
    fireEvent.click(screen.getByRole("radio", { name: "Invite" }));

    const field = screen.getByRole("textbox", {
      name: "Wallet address to invite",
    });
    expect(field).toHaveAttribute("name", "invite");
    expect(field).toHaveAttribute("placeholder", "Paste their address…");
    expect(field).toHaveAttribute("autocomplete", "off");

    fireEvent.change(field, { target: { value: "not-a-key" } });
    expect(field).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText("Not a valid wallet address.")).toBeInTheDocument();

    fireEvent.change(field, {
      target: { value: Keypair.generate().publicKey.toBase58() },
    });
    expect(field).toHaveAttribute("aria-invalid", "false");
  });
});
