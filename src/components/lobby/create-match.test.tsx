import { Keypair, type PublicKey } from "@solana/web3.js";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CreateMatch } from "./create-match";

const mocks = vi.hoisted(() => ({
  nearestValidator: vi.fn(() => new Promise(() => {})),
  config: { data: undefined } as {
    data: { allowedValidators: PublicKey[] } | undefined;
  },
}));

// The form's chain calls are out of scope here; only what it shows is under test.
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/components/hooks/use-chain", () => ({
  useProgram: () => ({}),
  useSigner: () => null,
  useConfig: () => mocks.config,
  requireSigner: vi.fn(),
}));
vi.mock("@/chain/connections", () => ({
  baseConnection: vi.fn(),
  nearestValidator: mocks.nearestValidator,
}));
vi.mock("@/chain/lobby", () => ({ createMatch: vi.fn() }));

beforeEach(() => {
  mocks.config.data = undefined;
  mocks.nearestValidator
    .mockReset()
    .mockImplementation(() => new Promise(() => {}));
});

describe("CreateMatch", () => {
  it("explains when the program allows no rollup validator we know", () => {
    mocks.config.data = { allowedValidators: [Keypair.generate().publicKey] };
    render(<CreateMatch cards={[]} />);
    expect(
      screen.getByText("No rollup validator is available for new matches."),
    ).toBeInTheDocument();
    expect(mocks.nearestValidator).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Pick 3 more" })).toBeDisabled();
  });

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
