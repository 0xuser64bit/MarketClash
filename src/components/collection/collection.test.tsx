import { Keypair, type PublicKey } from "@solana/web3.js";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { OwnedCard } from "@/chain/client";
import { Collection, sortCards } from "./collection";

const hooks = vi.hoisted(() => ({
  wallet: null as PublicKey | null,
  cards: { data: undefined, loading: false } as {
    data: OwnedCard[] | undefined;
    loading: boolean;
    error?: unknown;
    refresh?: () => Promise<void>;
  },
}));

vi.mock("@solana/wallet-adapter-react", () => ({
  useWallet: () => ({ publicKey: hooks.wallet }),
}));
// The page's hooks read the chain; this test covers what it shows.
vi.mock("@/components/hooks/use-chain", () => ({
  useOwnedCards: () => hooks.cards,
}));
vi.mock("@/chain/explorer", () => ({
  addressUrl: (a: { toString(): string }) => `https://explorer.test/${a}`,
}));
vi.mock("@/components/wallet/wallet-button", () => ({
  WalletButton: () => <button type="button">Connect wallet</button>,
}));

const card = (rarity: number, serial: number, asset = 0): OwnedCard => ({
  address: Keypair.generate().publicKey,
  mint: Keypair.generate().publicKey,
  tokenAccount: Keypair.generate().publicKey,
  asset,
  rarity,
  serial: BigInt(serial),
  origin: serial > 20 ? 1 : 0,
  mintedBy: Keypair.generate().publicKey,
  mintedAt: 0,
});

beforeEach(() => {
  hooks.wallet = Keypair.generate().publicKey;
  hooks.cards = { data: [], loading: false };
});

describe("sortCards", () => {
  it("puts the rarest first, then the newest", () => {
    const cards = [card(0, 26), card(0, 29), card(2, 5), card(0, 28)];
    expect(sortCards(cards).map((c) => Number(c.serial))).toEqual([
      5, 29, 28, 26,
    ]);
  });
});

describe("Collection", () => {
  it("asks for a wallet, then points an empty wallet at the starter deck", () => {
    hooks.wallet = null;
    const { rerender } = render(<Collection />);
    expect(
      screen.getByRole("button", { name: "Connect wallet" }),
    ).toBeInTheDocument();

    hooks.wallet = Keypair.generate().publicKey;
    rerender(<Collection />);
    expect(
      screen.getByRole("link", { name: "Claim your starter deck" }),
    ).toHaveAttribute("href", "/play");
  });

  it("reports a failed card read with a retry instead of an empty binder", () => {
    const refresh = vi.fn(() => Promise.resolve());
    hooks.cards = {
      data: undefined,
      loading: false,
      error: new Error("RPC down"),
      refresh,
    };
    render(<Collection />);
    expect(screen.getByRole("alert")).toHaveTextContent(
      /Could not read your cards/,
    );
    expect(screen.queryByText("No cards yet.")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("files cards by printing grade, with counts and an empty grade explained", () => {
    hooks.cards = {
      data: [card(0, 15, 0), card(0, 16, 1), card(1, 22, 4)],
      loading: false,
    };
    render(<Collection />);
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    expect(screen.getByText("No. 0022")).toBeInTheDocument();
    expect(screen.getByText("Reward")).toBeInTheDocument();
    expect(
      screen.getByRole("link", {
        name: "Mint of WIF Rare No. 0022 on the explorer",
      }),
    ).toHaveAttribute(
      "href",
      expect.stringContaining("https://explorer.test/"),
    );

    fireEvent.click(screen.getByRole("radio", { name: "Common 2" }));
    expect(screen.getAllByRole("listitem")).toHaveLength(2);

    fireEvent.click(screen.getByRole("radio", { name: "Legendary 0" }));
    expect(screen.queryAllByRole("listitem")).toHaveLength(0);
    expect(screen.getByText(/Legendary 5% of the time/)).toBeInTheDocument();
  });
});
