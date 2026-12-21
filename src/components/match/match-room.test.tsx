import {
  Keypair,
  PublicKey,
  type TransactionInstruction,
} from "@solana/web3.js";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { type MatchView, claimRewardIx, settleMatchIx } from "@/chain/client";
import { commitmentHash } from "@/chain/commitment";
import { createSession, saveMove } from "@/chain/session";
import { sendInstructions } from "@/chain/tx";
import { MatchRoom } from "./match-room";

const mocks = vi.hoisted(() => ({
  publicKey: null as PublicKey | null,
  live: null as unknown as {
    match: MatchView | null;
    location: "loading" | "base" | "delegated" | "missing";
    validator: null;
    live: boolean;
    version: number;
  },
  arena: undefined as unknown,
  rewardEligible: (() => true) as () => boolean,
  clock: { now: 1_000 as number | null, offset: 0 },
  signer: null as { publicKey: PublicKey } | null,
  refresh: vi.fn(() => Promise.resolve()),
  untilOnBase: vi.fn<() => Promise<MatchView>>(),
  fetchCard: vi.fn(),
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children: React.ReactNode;
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("@solana/wallet-adapter-react", () => ({
  useWallet: () => ({ publicKey: mocks.publicKey }),
}));
vi.mock("@/chain/client", () => ({
  SEATS: 2,
  NO_WINNER: 255,
  DRAW: 2,
  MOVE_PENDING: 0,
  MOVE_REVEALED: 1,
  MOVE_FORFEITED: 2,
  claimRewardIx: vi.fn(),
  commitMoveIx: vi.fn(),
  fetchCard: (...args: unknown[]) => mocks.fetchCard(...args),
  fetchProfile: vi.fn(),
  rotateSessionKeyIx: vi.fn(),
  settleMatchIx: vi.fn(),
  rewardEligible: () => mocks.rewardEligible(),
}));
vi.mock("@/chain/connections", () => ({
  BlockhashCache: class {},
  baseConnection: () => ({}),
  erConnection: () => ({}),
}));
vi.mock("@/chain/lobby", () => ({ canJoin: () => false }));
vi.mock("@/chain/tx", () => ({
  keypairSigner: vi.fn(),
  sendInstructions: vi.fn(),
}));
vi.mock("@/components/game/game-host", () => ({
  GameHost: ({ state }: { state: unknown }) => {
    mocks.arena = state;
    return <div data-testid="arena" />;
  },
}));
vi.mock("@/components/hooks/use-activity", () => ({
  useActivity: () => ({
    entries: [],
    track: (_label: string, _validator: unknown, send: () => Promise<string>) =>
      send(),
  }),
}));
vi.mock("@/components/hooks/use-autopilot", () => ({
  useAutopilot: vi.fn(),
}));
vi.mock("@/components/hooks/use-chain", () => ({
  useProgram: () => ({}),
  useSigner: () => mocks.signer,
  requireSigner: () => {
    if (!mocks.signer) throw new Error("no wallet");
    return mocks.signer;
  },
  useOwnedCards: () => ({
    data: [],
    loading: false,
    error: undefined,
    refresh: () => Promise.resolve(),
  }),
  userMessage: () => "error",
}));
vi.mock("@/components/hooks/use-match", () => ({
  useChainClock: () => mocks.clock,
  useMatch: () => ({
    ...mocks.live,
    refresh: mocks.refresh,
    untilOnBase: mocks.untilOnBase,
  }),
  usePrices: () => ({ latest: [], history: [] }),
}));
vi.mock("@/components/hooks/use-poll", () => ({
  usePoll: () => ({
    data: undefined,
    loading: false,
    error: undefined,
    refresh: () => Promise.resolve(),
  }),
}));
vi.mock("@/components/lobby/match-lists", () => ({
  JoinDialog: () => null,
}));
vi.mock("@/components/wallet/wallet-button", () => ({
  shortKey: (key: string) => key.slice(0, 4) + "…" + key.slice(-4),
  WalletButton: () => <button type="button">Connect wallet</button>,
}));

const pending = { card: 0, direction: 0, state: 0 };

function fakeMatch(overrides: Partial<MatchView> = {}): MatchView {
  const zeroPrices = [0n, 0n, 0n, 0n, 0n, 0n];
  const player = Keypair.generate().publicKey;
  const opponent = Keypair.generate().publicKey;
  return {
    address: Keypair.generate().publicKey,
    creator: player,
    nonce: 1n,
    matchId: 9n,
    status: "active",
    validator: PublicKey.default,
    invited: PublicKey.default,
    stakeLamports: 0n,
    windowSecs: 20,
    createdAt: 1_000,
    players: [player, opponent],
    sessionKeys: [PublicKey.default, PublicKey.default],
    loadouts: [
      [
        { mint: Keypair.generate().publicKey, asset: 0, rarity: 0 },
        { mint: Keypair.generate().publicKey, asset: 1, rarity: 0 },
        { mint: Keypair.generate().publicKey, asset: 2, rarity: 0 },
      ],
      [
        { mint: Keypair.generate().publicKey, asset: 0, rarity: 0 },
        { mint: Keypair.generate().publicKey, asset: 1, rarity: 0 },
        { mint: Keypair.generate().publicKey, asset: 2, rarity: 0 },
      ],
    ],
    seed: new Uint8Array(32),
    vrfRequestedAt: 0,
    delegatedAt: 1,
    events: [0, 0, 0],
    round: 0,
    phase: "commit",
    phaseDeadline: 1_030,
    windowEnd: 0,
    commitments: [new Uint8Array(32), new Uint8Array(32)],
    committed: [false, false],
    moves: [
      [pending, pending, pending],
      [pending, pending, pending],
    ],
    startPrices: [zeroPrices, zeroPrices, zeroPrices],
    endPrices: [zeroPrices, zeroPrices, zeroPrices],
    roundPnl: [
      [0, 0, 0],
      [0, 0, 0],
    ],
    totals: [0, 0],
    roundWins: [0, 0],
    cardsUsed: [0, 0],
    winner: 255,
    finishedAt: 0,
    settled: false,
    rewardClaimed: false,
    ...overrides,
  };
}

beforeEach(() => {
  window.localStorage.clear();
  mocks.publicKey = null;
  mocks.signer = null;
  mocks.refresh = vi.fn(() => Promise.resolve());
  mocks.untilOnBase.mockReset();
  mocks.fetchCard.mockReset();
  mocks.fetchCard.mockResolvedValue(null);
  mocks.arena = undefined;
  mocks.rewardEligible = () => true;
  mocks.clock = { now: 1_000, offset: 0 };
  vi.mocked(sendInstructions).mockReset();
  vi.mocked(settleMatchIx).mockReset();
  vi.mocked(claimRewardIx).mockReset();
  mocks.live = {
    match: null,
    location: "loading",
    validator: null,
    live: true,
    version: 1,
  };
});

describe("MatchRoom", () => {
  it("hides the commit timer until chain time is known", () => {
    const match = fakeMatch();
    const player = match.players[0];
    const session = createSession(window.localStorage, match.address);
    mocks.publicKey = player;
    mocks.clock = { now: null, offset: 0 };
    mocks.live = {
      match: {
        ...match,
        sessionKeys: [session.publicKey, PublicKey.default],
      },
      location: "delegated",
      validator: null,
      live: true,
      version: 1,
    };

    render(<MatchRoom address={match.address.toBase58()} />);
    expect(
      screen.getByRole("button", { name: "Pick a card and a side" }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/to commit/)).toBeNull();
  });

  it("shows the stored move that matches the commitment, not a newer failed retry", async () => {
    const match = fakeMatch();
    const player = match.players[0];
    const session = createSession(window.localStorage, match.address);
    const matching = {
      card: 0,
      direction: 0,
      salt: new Uint8Array(32).fill(1),
    };
    const stale = { card: 1, direction: 1, salt: new Uint8Array(32).fill(2) };
    saveMove(window.localStorage, match.address, 0, matching);
    saveMove(window.localStorage, match.address, 0, stale);
    const hash = await commitmentHash(
      match.address,
      0,
      0,
      matching.card,
      matching.direction,
      matching.salt,
    );
    mocks.publicKey = player;
    mocks.live = {
      match: {
        ...match,
        phase: "window",
        windowEnd: 2_000,
        sessionKeys: [session.publicKey, PublicKey.default],
        commitments: [hash, new Uint8Array(32)],
        committed: [true, false],
      },
      location: "delegated",
      validator: null,
      live: true,
      version: 1,
    };

    render(<MatchRoom address={match.address.toBase58()} />);
    await waitFor(() => {
      const arena = mocks.arena as {
        seats: { status: string }[];
      };
      expect(arena?.seats[1]?.status).toBe("SOL long · position open");
    });
  });

  it("clears the card pick when the room switches to another match", () => {
    const first = fakeMatch();
    const second = fakeMatch();
    const firstSession = createSession(window.localStorage, first.address);
    const secondSession = createSession(window.localStorage, second.address);
    mocks.publicKey = first.players[0];
    mocks.live = {
      match: {
        ...first,
        sessionKeys: [firstSession.publicKey, PublicKey.default],
      },
      location: "delegated",
      validator: null,
      live: true,
      version: 1,
    };

    const { rerender } = render(
      <MatchRoom address={first.address.toBase58()} />,
    );
    const card = () => screen.getByRole("radio", { name: "BTC Common, 20×" });
    fireEvent.click(card());
    expect(card()).toBeChecked();

    mocks.publicKey = second.players[0];
    mocks.live = {
      match: {
        ...second,
        sessionKeys: [secondSession.publicKey, PublicKey.default],
      },
      location: "delegated",
      validator: null,
      live: true,
      version: 2,
    };
    rerender(<MatchRoom address={second.address.toBase58()} />);
    expect(card()).not.toBeChecked();
  });

  it("describes a voided settlement as a refund without rating changes", () => {
    const match = fakeMatch({
      status: "voided",
      phase: "done",
      round: 2,
      stakeLamports: 10_000_000n,
    });
    mocks.publicKey = match.players[0];
    mocks.live = {
      match: { ...match, settled: false, winner: 255 },
      location: "base",
      validator: null,
      live: true,
      version: 1,
    };

    render(<MatchRoom address={match.address.toBase58()} />);
    expect(
      screen.getByText(/refunds both stakes and changes no ratings/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/records both ratings/)).toBeNull();
    expect(
      screen.getByText(/Refunds both 0\.01 SOL stakes from the vault/),
    ).toBeInTheDocument();
  });

  it("keeps a connected non-player as a spectator despite a stored session key", () => {
    const match = fakeMatch();
    const session = createSession(window.localStorage, match.address);
    mocks.publicKey = Keypair.generate().publicKey;
    mocks.live = {
      match: {
        ...match,
        sessionKeys: [session.publicKey, PublicKey.default],
      },
      location: "delegated",
      validator: null,
      live: true,
      version: 1,
    };

    render(<MatchRoom address={match.address.toBase58()} />);
    expect(
      screen.queryByRole("button", { name: "Pick a card and a side" }),
    ).toBeNull();
    expect(screen.queryByText("Round 1 of 3")).toBeNull();
  });

  it("does not offer a reward claim for a walkover win", () => {
    const match = fakeMatch({ status: "finished", phase: "done", round: 2 });
    const player = match.players[0];
    mocks.publicKey = player;
    mocks.rewardEligible = () => false;
    mocks.live = {
      match: {
        ...match,
        settled: true,
        winner: 0,
        moves: [
          [pending, pending, pending],
          [pending, pending, pending],
        ],
      },
      location: "base",
      validator: null,
      live: true,
      version: 1,
    };

    render(<MatchRoom address={match.address.toBase58()} />);
    expect(
      screen.queryByRole("button", { name: "Claim reward card" }),
    ).toBeNull();
    expect(
      screen.getByText(
        /A reward card needs a decisive match in which both players revealed a move/,
      ),
    ).toBeInTheDocument();
  });

  it("lets the winner claim while the match is still returning to Solana", async () => {
    const match = fakeMatch({ status: "finished", phase: "done", round: 2 });
    const player = match.players[0];
    mocks.publicKey = player;
    mocks.signer = { publicKey: player };
    mocks.live = {
      match: { ...match, winner: 0, settled: false },
      location: "delegated",
      validator: null,
      live: true,
      version: 1,
    };
    let land: (m: MatchView) => void = () => {};
    mocks.untilOnBase.mockReturnValue(
      new Promise<MatchView>((resolve) => {
        land = resolve;
      }),
    );
    vi.mocked(settleMatchIx).mockResolvedValue({} as TransactionInstruction);
    vi.mocked(claimRewardIx).mockResolvedValue({} as TransactionInstruction);
    vi.mocked(sendInstructions).mockResolvedValue("signature");

    render(<MatchRoom address={match.address.toBase58()} />);
    expect(
      screen.getByRole("heading", { name: "You won" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Reward unlocked")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Claim reward card" }));

    // Nothing is signed until the final state is on Solana.
    expect(
      await screen.findByRole("button", { name: "Finalizing on Solana…" }),
    ).toBeDisabled();
    expect(sendInstructions).not.toHaveBeenCalled();

    land({ ...match, winner: 0, settled: false });
    await waitFor(() => expect(sendInstructions).toHaveBeenCalledTimes(1));
    expect(vi.mocked(sendInstructions).mock.calls[0]?.[2]).toHaveLength(2);
  });

  it("settles and claims a won reward in one transaction, then shows the card", async () => {
    const match = fakeMatch({ status: "finished", phase: "done", round: 2 });
    const player = match.players[0];
    mocks.publicKey = player;
    mocks.signer = { publicKey: player };
    mocks.live = {
      match: { ...match, winner: 0, settled: false },
      location: "base",
      validator: null,
      live: true,
      version: 1,
    };
    mocks.untilOnBase.mockResolvedValue({
      ...match,
      winner: 0,
      settled: false,
    });
    mocks.fetchCard.mockResolvedValue({ asset: 1, rarity: 3 });
    mocks.refresh.mockImplementation(() => {
      mocks.live = {
        ...mocks.live,
        match: { ...match, winner: 0, settled: true, rewardClaimed: true },
        version: 2,
      };
      return Promise.resolve();
    });
    vi.mocked(settleMatchIx).mockResolvedValue({} as TransactionInstruction);
    vi.mocked(claimRewardIx).mockResolvedValue({} as TransactionInstruction);
    vi.mocked(sendInstructions).mockResolvedValue("signature");

    const { rerender } = render(
      <MatchRoom address={match.address.toBase58()} />,
    );
    expect(screen.queryByRole("button", { name: "Settle match" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Claim reward card" }));

    await waitFor(() => expect(sendInstructions).toHaveBeenCalledTimes(1));
    expect(settleMatchIx).toHaveBeenCalledTimes(1);
    expect(claimRewardIx).toHaveBeenCalledTimes(1);
    expect(vi.mocked(sendInstructions).mock.calls[0]?.[2]).toHaveLength(2);
    await waitFor(() => expect(mocks.refresh).toHaveBeenCalled());
    rerender(<MatchRoom address={match.address.toBase58()} />);

    expect(await screen.findByText("Reward minted")).toBeInTheDocument();
    expect(screen.getByText("BTC Legendary")).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: /BTC Legendary card/ }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Claim reward card" }),
    ).toBeNull();
  });

  it("rains confetti for the winner and drizzle for the loser", () => {
    const match = fakeMatch({ status: "finished", phase: "done", round: 2 });
    const player = match.players[0];
    mocks.publicKey = player;
    mocks.live = {
      match: { ...match, winner: 0, settled: true, rewardClaimed: true },
      location: "base",
      validator: null,
      live: true,
      version: 1,
    };
    const { rerender } = render(
      <MatchRoom address={match.address.toBase58()} />,
    );
    expect(screen.getByTestId("celebration").children.length).toBe(72);

    mocks.live = {
      match: { ...match, winner: 1, settled: true, rewardClaimed: true },
      location: "base",
      validator: null,
      live: true,
      version: 2,
    };
    rerender(<MatchRoom address={match.address.toBase58()} />);
    expect(screen.getByTestId("celebration").children.length).toBe(42);
  });

  it("claims alone when the opponent settled a moment earlier", async () => {
    const match = fakeMatch({ status: "finished", phase: "done", round: 2 });
    const player = match.players[0];
    mocks.publicKey = player;
    mocks.signer = { publicKey: player };
    mocks.live = {
      match: { ...match, winner: 0, settled: false },
      location: "base",
      validator: null,
      live: true,
      version: 1,
    };
    mocks.untilOnBase
      .mockResolvedValueOnce({ ...match, winner: 0, settled: false })
      .mockResolvedValueOnce({ ...match, winner: 0, settled: true });
    vi.mocked(settleMatchIx).mockResolvedValue({} as TransactionInstruction);
    vi.mocked(claimRewardIx).mockResolvedValue({} as TransactionInstruction);
    vi.mocked(sendInstructions)
      .mockRejectedValueOnce(new Error("AlreadySettled"))
      .mockResolvedValueOnce("signature");

    render(<MatchRoom address={match.address.toBase58()} />);
    fireEvent.click(screen.getByRole("button", { name: "Claim reward card" }));

    await waitFor(() => expect(sendInstructions).toHaveBeenCalledTimes(2));
    expect(vi.mocked(sendInstructions).mock.calls[0]?.[2]).toHaveLength(2);
    expect(vi.mocked(sendInstructions).mock.calls[1]?.[2]).toHaveLength(1);
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
