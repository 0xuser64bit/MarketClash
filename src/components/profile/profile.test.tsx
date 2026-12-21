import { Keypair, LAMPORTS_PER_SOL, type PublicKey } from "@solana/web3.js";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ProfileView } from "@/chain/client";
import { Profile } from "./profile";

type Polled = {
  data: unknown;
  loading: boolean;
  error?: unknown;
  refresh: () => Promise<void>;
};
const polled = (data: unknown, loading = false, error?: unknown): Polled => ({
  data,
  loading,
  error,
  refresh: vi.fn(() => Promise.resolve()),
});

const hooks = vi.hoisted(() => ({
  wallet: null as PublicKey | null,
  profile: undefined as unknown as Polled,
  cards: undefined as unknown as Polled,
  balance: undefined as unknown as Polled,
}));

vi.mock("@solana/wallet-adapter-react", () => ({
  useWallet: () => ({ publicKey: hooks.wallet }),
}));
vi.mock("@/components/hooks/use-chain", () => ({
  useProfile: () => hooks.profile,
  useOwnedCards: () => hooks.cards,
  useBalance: () => hooks.balance,
}));
// The children have their own chain reads; this test covers which screen shows.
vi.mock("@/components/wallet/wallet-button", () => ({
  WalletButton: () => <button type="button">Connect wallet</button>,
}));
vi.mock("@/components/lobby/match-lists", () => ({
  MyMatches: () => <p>My matches</p>,
}));
vi.mock("@/components/collection/collection", () => ({
  Collection: () => <p>Collection binder</p>,
}));

const profile = (): ProfileView => ({
  address: Keypair.generate().publicKey,
  authority: Keypair.generate().publicKey,
  rating: 1016,
  wins: 1,
  losses: 0,
  draws: 0,
  matchesPlayed: 1,
  cardsMinted: 1,
  starterClaimed: 7,
  totalPnlCents: 36_560,
  createdAt: 0,
});

beforeEach(() => {
  hooks.wallet = Keypair.generate().publicKey;
  hooks.profile = polled(profile());
  hooks.cards = polled([{}, {}, {}]);
  hooks.balance = polled(LAMPORTS_PER_SOL);
});

describe("Profile", () => {
  it("asks for a wallet first", () => {
    hooks.wallet = null;
    render(<Profile />);
    expect(
      screen.getByRole("region", { name: "Connect to see your profile." }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Connect wallet" }),
    ).toBeInTheDocument();
  });

  it("waits for the profile before choosing a screen", () => {
    hooks.profile = polled(undefined, true);
    render(<Profile />);
    expect(
      screen.getByText("Reading your profile from Solana…"),
    ).toBeInTheDocument();
  });

  it("shows a retry state when the profile read fails", () => {
    hooks.profile = polled(undefined, false, new Error("RPC down"));
    render(<Profile />);
    expect(screen.getByRole("alert")).toHaveTextContent(
      /Could not read your player account/,
    );
  });

  it("points a wallet with no profile at the lobby", () => {
    hooks.profile = polled(null);
    render(<Profile />);
    expect(screen.getByText(/No player profile/)).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Go to the lobby" }),
    ).toHaveAttribute("href", "/play");
    expect(screen.getByText("My matches")).toBeInTheDocument();
  });

  it("shows the record, the matches and the collection", () => {
    render(<Profile />);
    expect(
      screen.getByRole("region", { name: "Your record" }),
    ).toBeInTheDocument();
    expect(screen.getByText("1016")).toBeInTheDocument();
    expect(screen.getByText("1W 0L 0D")).toBeInTheDocument();
    expect(screen.getByText("My matches")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Collection" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Collection binder")).toBeInTheDocument();
  });
});
