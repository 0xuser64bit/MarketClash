import { Keypair } from "@solana/web3.js";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ProfileView } from "@/chain/client";
import { Leaderboard, rankProfiles } from "./leaderboard";

const hooks = vi.hoisted(() => ({
  profiles: { data: undefined, loading: true } as {
    data: ProfileView[] | undefined;
    loading: boolean;
    error?: unknown;
    refresh?: () => Promise<void>;
  },
  wallet: null as ProfileView["authority"] | null,
}));

vi.mock("@solana/wallet-adapter-react", () => ({
  useWallet: () => ({ publicKey: hooks.wallet }),
}));
vi.mock("@/components/hooks/use-chain", () => ({
  useProfiles: () => hooks.profiles,
}));

const profile = (overrides: Partial<ProfileView>): ProfileView => ({
  address: Keypair.generate().publicKey,
  authority: Keypair.generate().publicKey,
  rating: 1000,
  wins: 0,
  losses: 0,
  draws: 0,
  matchesPlayed: 1,
  cardsMinted: 0,
  starterClaimed: 7,
  totalPnlCents: 0,
  createdAt: 0,
  ...overrides,
});

beforeEach(() => {
  hooks.profiles = { data: undefined, loading: true };
  hooks.wallet = null;
});

describe("rankProfiles", () => {
  it("ranks by rating, then wins, then PnL, leaving out players with no matches", () => {
    const idle = profile({ rating: 2000, matchesPlayed: 0 });
    const top = profile({ rating: 1100 });
    const moreWins = profile({ rating: 1000, wins: 3 });
    const morePnl = profile({ rating: 1000, wins: 1, totalPnlCents: 900 });
    const last = profile({ rating: 1000, wins: 1, totalPnlCents: -50 });

    expect(rankProfiles([last, idle, morePnl, top, moreWins])).toEqual([
      top,
      moreWins,
      morePnl,
      last,
    ]);
  });
});

describe("Leaderboard", () => {
  it("shows a loading state, then an empty state", () => {
    const { rerender } = render(<Leaderboard />);
    expect(screen.getByText("Loading players…")).toBeInTheDocument();

    hooks.profiles = { data: [], loading: false };
    rerender(<Leaderboard />);
    expect(screen.getByText(/No ranked matches yet/)).toBeInTheDocument();
  });

  it("lists ranked players and marks the connected wallet", () => {
    const me = profile({ rating: 1016, wins: 1, totalPnlCents: 36_560 });
    hooks.profiles = {
      data: [profile({ rating: 984, losses: 1 }), me],
      loading: false,
    };
    hooks.wallet = me.authority;
    render(<Leaderboard />);

    const rows = within(
      screen.getByRole("table", { name: "Players ranked by rating" }),
    ).getAllByRole("row");
    expect(rows).toHaveLength(3);
    expect(within(rows[1] as HTMLElement).getByText("you")).toBeInTheDocument();
    expect(within(rows[1] as HTMLElement).getByText("+$365.60")).toHaveClass(
      "text-gain",
    );
    expect(rows[1]).toHaveAttribute("aria-current", "true");
    expect(rows[2]).not.toHaveAttribute("aria-current");
    expect(within(rows[1] as HTMLElement).getByText("01")).toBeInTheDocument();
  });

  it("reports a failed profile read with a retry instead of an empty board", () => {
    const refresh = vi.fn(() => Promise.resolve());
    hooks.profiles = {
      data: undefined,
      loading: false,
      error: new Error("RPC down"),
      refresh,
    };
    render(<Leaderboard />);
    expect(screen.getByRole("alert")).toHaveTextContent(
      /Could not read the leaderboard/,
    );
    expect(screen.queryByText(/No ranked matches yet/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("points an empty board at the lobby", () => {
    hooks.profiles = { data: [], loading: false };
    render(<Leaderboard />);
    expect(screen.getByRole("link", { name: "Play a match" })).toHaveAttribute(
      "href",
      "/play",
    );
  });
});
