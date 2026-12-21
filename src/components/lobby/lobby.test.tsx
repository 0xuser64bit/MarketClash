import { Keypair, LAMPORTS_PER_SOL, type PublicKey } from "@solana/web3.js";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ProfileView } from "@/chain/client";
import { Lobby } from "./lobby";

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
  useConnection: () => ({ connection: {} }),
}));
// Chain modules derive PDAs at import, which jsdom cannot do; the lobby only needs these.
vi.mock("@/chain/client", () => ({ fetchOwnedCards: vi.fn() }));
vi.mock("@/chain/connections", () => ({ baseConnection: vi.fn() }));
vi.mock("@/chain/onboarding", () => ({
  missingStarters: (p: { starterClaimed: number } | null) =>
    [0, 1, 2].filter((slot) => ((p?.starterClaimed ?? 0) & (1 << slot)) === 0),
}));
vi.mock("@/components/hooks/use-chain", () => ({
  useProgram: () => ({}),
  useProfile: () => hooks.profile,
  useOwnedCards: () => hooks.cards,
  useBalance: () => hooks.balance,
}));
// The children have their own chain reads; this test covers which screen the lobby shows.
vi.mock("@/components/wallet/wallet-button", () => ({
  WalletButton: () => <button type="button">Connect wallet</button>,
}));
vi.mock("./onboarding", () => ({
  Onboarding: () => <p>Onboarding</p>,
  FaucetHint: () => <p>Low balance</p>,
  StarterDeck: () => <p>Starter deck</p>,
}));
vi.mock("./create-match", () => ({ CreateMatch: () => <p>Create match</p> }));
vi.mock("./match-lists", () => ({
  OpenMatches: () => <p>Open matches</p>,
  MyMatches: () => <p>Your matches</p>,
}));

const profile = (starterClaimed: number): ProfileView => ({
  address: Keypair.generate().publicKey,
  authority: Keypair.generate().publicKey,
  rating: 1016,
  wins: 1,
  losses: 0,
  draws: 0,
  matchesPlayed: 1,
  cardsMinted: 1,
  starterClaimed,
  totalPnlCents: 36_560,
  createdAt: 0,
});

beforeEach(() => {
  hooks.wallet = Keypair.generate().publicKey;
  hooks.profile = polled(profile(7));
  hooks.cards = polled([{}, {}, {}]);
  hooks.balance = polled(LAMPORTS_PER_SOL);
});

describe("Lobby", () => {
  it("asks for a wallet first", () => {
    hooks.wallet = null;
    render(<Lobby />);
    expect(
      screen.getByRole("region", { name: "Connect to play" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Connect wallet" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Starter deck")).toBeInTheDocument();
  });

  it("waits for the profile before choosing a screen", () => {
    hooks.profile = polled(undefined, true);
    render(<Lobby />);
    expect(
      screen.getByText("Reading your profile from Solana…"),
    ).toBeInTheDocument();
  });

  it.each([
    ["no profile", null],
    ["a missing starter card", profile(0b011)],
  ])("onboards a player with %s", (_case, data) => {
    hooks.profile = polled(data);
    render(<Lobby />);
    expect(screen.getByText("Onboarding")).toBeInTheDocument();
    expect(screen.queryByText("Create match")).toBeNull();
  });

  it("shows a retry state instead of onboarding when the profile read fails", () => {
    hooks.profile = polled(undefined, false, new Error("RPC down"));
    render(<Lobby />);
    expect(screen.getByRole("alert")).toHaveTextContent(
      /Could not read your player account/,
    );
    expect(screen.queryByText("Onboarding")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(hooks.profile.refresh).toHaveBeenCalledOnce();
  });

  it("shows stats, matches and the faucet hint once onboarded", () => {
    hooks.balance = polled(0.01 * LAMPORTS_PER_SOL);
    render(<Lobby />);
    expect(
      screen.getByRole("region", { name: "Your record" }),
    ).toBeInTheDocument();
    expect(screen.getByText("+$365.60")).toHaveClass("text-gain");
    expect(screen.getByText("1W 0L 0D")).toBeInTheDocument();
    expect(screen.getByText("Create match")).toBeInTheDocument();
    expect(screen.getByText("Open matches")).toBeInTheDocument();
    expect(screen.getByText("Low balance")).toBeInTheDocument();
  });

  it("leads with the new match form, then the live side lists", () => {
    render(<Lobby />);
    const create = screen.getByText("Create match");
    const seats = screen.getByText("Open matches");
    const mine = screen.getByText("Your matches");
    expect(
      create.compareDocumentPosition(seats) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      create.compareDocumentPosition(mine) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });
});
