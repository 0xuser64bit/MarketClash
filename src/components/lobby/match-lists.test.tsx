import { Keypair, PublicKey } from "@solana/web3.js";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MatchView, OwnedCard } from "@/chain/client";
import { joinMatch } from "@/chain/lobby";
import { JoinDialog, MyMatches } from "./match-lists";

const mocks = vi.hoisted(() => ({
  publicKey: null as PublicKey | null,
  localMatches: [] as { view: MatchView; location: "base" | "delegated" }[],
  signer: null as { publicKey: PublicKey } | null,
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
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@solana/wallet-adapter-react", () => ({
  useWallet: () => ({ publicKey: mocks.publicKey }),
}));
vi.mock("@/chain/client", () => ({ fetchMatchesByAddress: vi.fn() }));
vi.mock("@/chain/connections", () => ({ baseConnection: vi.fn() }));
vi.mock("@/chain/lobby", () => ({
  canJoin: () => false,
  cancelMatch: vi.fn(),
  joinMatch: vi.fn(),
}));
vi.mock("@/chain/session", () => ({ sessionMatchKeys: () => [] }));
vi.mock("@/components/hooks/use-chain", () => ({
  useOpenMatches: () => ({
    data: [],
    loading: false,
    error: undefined,
    refresh: vi.fn(),
  }),
  usePlayerMatches: () => ({
    data: [],
    loading: false,
    error: undefined,
    refresh: vi.fn(),
  }),
  useProgram: () => ({}),
  useSigner: () => mocks.signer,
  requireSigner: (signer: unknown) => {
    if (!signer) throw new Error("no wallet");
    return signer;
  },
}));
vi.mock("@/components/hooks/use-poll", () => ({
  usePoll: () => ({
    data: mocks.localMatches,
    loading: false,
    error: undefined,
    refresh: vi.fn(),
  }),
}));

const match = (players: [PublicKey, PublicKey]): MatchView =>
  ({
    address: Keypair.generate().publicKey,
    creator: players[0],
    nonce: 1n,
    matchId: 4n,
    status: "active",
    validator: PublicKey.default,
    invited: PublicKey.default,
    stakeLamports: 0n,
    windowSecs: 20,
    createdAt: 1_000,
    players,
    sessionKeys: [PublicKey.default, PublicKey.default],
    loadouts: [[], []],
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
    moves: [[], []],
    startPrices: [],
    endPrices: [],
    roundPnl: [],
    totals: [0, 0],
    roundWins: [0, 0],
    cardsUsed: [0, 0],
    winner: 255,
    finishedAt: 0,
    settled: false,
    rewardClaimed: false,
  }) as MatchView;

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
  mocks.publicKey = Keypair.generate().publicKey;
  mocks.localMatches = [];
  mocks.signer = null;
  vi.mocked(joinMatch).mockReset();
});

describe("MyMatches", () => {
  it("lists only delegated matches the connected wallet actually played", () => {
    const me = mocks.publicKey as PublicKey;
    const other = Keypair.generate().publicKey;
    mocks.localMatches = [
      { view: match([me, other]), location: "delegated" },
      {
        view: match([other, Keypair.generate().publicKey]),
        location: "delegated",
      },
    ];
    render(<MyMatches />);
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(screen.getByText("Live")).toBeInTheDocument();
  });
});

describe("JoinDialog", () => {
  it("releases the button after a successful join", async () => {
    // The match page push can leave this page alive in the router cache; a button
    // still showing "Waiting for wallet…" on the way back is the bug.
    mocks.signer = { publicKey: mocks.publicKey as PublicKey };
    vi.mocked(joinMatch).mockResolvedValue(undefined as never);
    const m = match([
      Keypair.generate().publicKey,
      mocks.publicKey as PublicKey,
    ]);
    render(
      <JoinDialog
        match={m}
        cards={[card(0), card(1), card(2)]}
        onClose={() => {}}
      />,
    );
    const button = screen.getByRole("button", { name: "Join and start" });
    fireEvent.click(button);
    await screen.findByRole("button", { name: "Waiting for wallet…" });
    const released = await screen.findByRole("button", {
      name: "Join and start",
    });
    expect(released).toBeEnabled();
  });
});
