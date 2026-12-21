import { Keypair, type PublicKey } from "@solana/web3.js";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createMatch } from "@/chain/lobby";
import { ER_VALIDATORS } from "@/chain/validators";
import type { OwnedCard } from "@/chain/client";
import { CreateMatch } from "./create-match";

const mocks = vi.hoisted(() => ({
  nearestValidator: vi.fn(() => new Promise(() => {})),
  config: { data: undefined } as {
    data: { allowedValidators: PublicKey[] } | undefined;
  },
  signer: null as {
    publicKey: PublicKey;
    signTransaction: () => Promise<never>;
  } | null,
}));

// The form's chain calls are out of scope here; only what it shows is under test.
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/components/hooks/use-chain", () => ({
  useProgram: () => ({}),
  useSigner: () => mocks.signer,
  useConfig: () => mocks.config,
  requireSigner: (signer: unknown) => {
    if (!signer) throw new Error("Connect a wallet first.");
    return signer;
  },
}));
vi.mock("@/chain/connections", () => ({
  baseConnection: vi.fn(),
  nearestValidator: mocks.nearestValidator,
}));
vi.mock("@/chain/lobby", () => ({ createMatch: vi.fn() }));

const card = (asset: number): OwnedCard => ({
  address: Keypair.generate().publicKey,
  mint: Keypair.generate().publicKey,
  tokenAccount: Keypair.generate().publicKey,
  asset,
  rarity: 0,
  serial: BigInt(asset + 1),
  origin: 0,
  mintedBy: Keypair.generate().publicKey,
  mintedAt: 0,
});

beforeEach(() => {
  mocks.config.data = undefined;
  mocks.signer = null;
  mocks.nearestValidator
    .mockReset()
    .mockImplementation(() => new Promise(() => {}));
  vi.mocked(createMatch).mockReset();
});

describe("CreateMatch", () => {
  it("submits once even when the form is submitted twice", async () => {
    mocks.signer = {
      publicKey: Keypair.generate().publicKey,
      signTransaction: () => Promise.reject(new Error("unused")),
    };
    mocks.nearestValidator.mockResolvedValue({
      validator: ER_VALIDATORS[0],
      latencies: { us: 10 },
    });
    vi.mocked(createMatch).mockImplementation(() => new Promise(() => {}));
    render(<CreateMatch cards={[card(0), card(1), card(2)]} />);
    const button = await screen.findByRole("button", { name: "Create match" });
    expect(button).toBeEnabled();
    const form = button.closest("form");
    expect(form).not.toBeNull();
    fireEvent.submit(form as HTMLFormElement);
    fireEvent.submit(form as HTMLFormElement);
    expect(createMatch).toHaveBeenCalledOnce();
  });

  it("releases the button after a successful submit", async () => {
    // The match page push can leave this page alive in the router cache; a button
    // still showing "Waiting for wallet…" on the way back is the bug.
    mocks.signer = {
      publicKey: Keypair.generate().publicKey,
      signTransaction: () => Promise.reject(new Error("unused")),
    };
    mocks.nearestValidator.mockResolvedValue({
      validator: ER_VALIDATORS[0],
      latencies: { us: 10 },
    });
    vi.mocked(createMatch).mockResolvedValue({
      address: Keypair.generate().publicKey,
    } as Awaited<ReturnType<typeof createMatch>>);
    render(<CreateMatch cards={[card(0), card(1), card(2)]} />);
    const button = await screen.findByRole("button", { name: "Create match" });
    fireEvent.submit(button.closest("form") as HTMLFormElement);
    await screen.findByRole("button", { name: "Waiting for wallet…" });
    const released = await screen.findByRole("button", {
      name: "Create match",
    });
    expect(released).toBeEnabled();
  });

  it("rejects inviting the connected wallet itself", () => {
    const wallet = Keypair.generate().publicKey;
    mocks.signer = {
      publicKey: wallet,
      signTransaction: () => Promise.reject(new Error("unused")),
    };
    render(<CreateMatch cards={[]} />);
    fireEvent.click(screen.getByRole("radio", { name: "Invite" }));
    const field = screen.getByRole("textbox", {
      name: "Wallet address to invite",
    });
    fireEvent.change(field, { target: { value: wallet.toBase58() } });
    expect(field).toHaveAttribute("aria-invalid", "true");
    expect(
      screen.getByText("You cannot invite your own wallet."),
    ).toBeInTheDocument();
  });

  it("does not show an infinite latency when every validator is unreachable", async () => {
    mocks.nearestValidator.mockResolvedValue({
      validator: ER_VALIDATORS[0],
      latencies: { us: Number.POSITIVE_INFINITY },
    });
    render(<CreateMatch cards={[]} />);
    await waitFor(() =>
      expect(screen.queryByText(/Finding the nearest rollup/)).toBeNull(),
    );
    expect(screen.queryByText(/Infinity/)).toBeNull();
  });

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
