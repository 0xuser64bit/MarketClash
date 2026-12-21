// @vitest-environment node
import { PublicKey } from "@solana/web3.js";
import { describe, expect, it } from "vitest";
import { MOVE_PENDING, MOVE_REVEALED, type MatchView } from "@/chain/client";
import {
  changeBp,
  chartSeries,
  describeMove,
  playedMask,
  toArenaState,
} from "./arena-model";

const A = new PublicKey("8ttfqCTZUd2cynZsUhrrGxJU873zeJCgiGTZWJCxk83d");
const B = new PublicKey("9XvWmQJ3LhWn9N2BPJPSh2XrjPeVRpGSqMBJqzkwQuY4");
const pending = { card: 0, direction: 0, state: MOVE_PENDING };

function fakeMatch(overrides: Partial<MatchView> = {}): MatchView {
  const zeros = () => [0n, 0n, 0n, 0n, 0n, 0n];
  return {
    address: PublicKey.default,
    creator: A,
    nonce: 1n,
    matchId: 7n,
    status: "active",
    validator: PublicKey.default,
    invited: PublicKey.default,
    stakeLamports: 0n,
    windowSecs: 20,
    createdAt: 1_000,
    players: [A, B],
    sessionKeys: [PublicKey.default, PublicKey.default],
    loadouts: [
      [
        { mint: A, asset: 0, rarity: 0 },
        { mint: A, asset: 1, rarity: 1 },
        { mint: A, asset: 2, rarity: 3 },
      ],
      [
        { mint: B, asset: 0, rarity: 0 },
        { mint: B, asset: 3, rarity: 2 },
        { mint: B, asset: 4, rarity: 0 },
      ],
    ],
    seed: new Uint8Array(32),
    vrfRequestedAt: 0,
    delegatedAt: 0,
    events: [1, 0, 4],
    round: 0,
    phase: "commit",
    phaseDeadline: 2_030,
    windowEnd: 0,
    commitments: [new Uint8Array(32), new Uint8Array(32)],
    committed: [false, false],
    moves: [
      [pending, pending, pending],
      [pending, pending, pending],
    ],
    startPrices: [zeros(), zeros(), zeros()],
    endPrices: [zeros(), zeros(), zeros()],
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

const labels = {
  names: ["Alice", "Bob"],
  details: ["Creator", "Challenger"],
} as const;
const history = { prices: [] };

describe("toArenaState", () => {
  it("puts the local player at the bottom and lets them pick during commit", () => {
    const state = toArenaState({
      match: fakeMatch(),
      seat: 1,
      clockOffset: 0,
      selectedCard: 2,
      history,
      labels,
    });
    expect(state.seats[1].label).toBe("Bob");
    expect(state.seats[1].isYou).toBe(true);
    expect(state.seats[0].label).toBe("Alice");
    expect(state.canSelect).toBe(true);
    expect(state.selectedCard).toBe(2);
    expect(state.event?.name).toBe("Bull Run");
    expect(state.deadlineMs).toBe(2_030_000);
    expect(state.phaseSecs).toBe(30);
    // Cards carry the asset's printing ink and their grade for the card face.
    expect(state.seats[1].cards[1]).toMatchObject({
      symbol: "BONK",
      ink: 0x5c4900,
      grade: 2,
      rarity: "Epic",
    });
  });

  it("converts chain deadlines to local time with the clock offset", () => {
    const state = toArenaState({
      match: fakeMatch({
        phase: "window",
        windowEnd: 2_100,
        committed: [true, true],
      }),
      seat: 0,
      clockOffset: 5,
      selectedCard: null,
      history,
      labels,
    });
    expect(state.deadlineMs).toBe(2_095_000);
    expect(state.phaseSecs).toBe(20);
    expect(state.canSelect).toBe(false);
    expect(state.seats[1].status).toBe("Position open");
  });

  it("does not let a spectator select and hides opponents' unrevealed moves", () => {
    const state = toArenaState({
      match: fakeMatch({ committed: [true, false] }),
      seat: null,
      clockOffset: 0,
      selectedCard: 1,
      history,
      labels,
    });
    expect(state.canSelect).toBe(false);
    expect(state.selectedCard).toBeNull();
    expect(state.seats[1].status).toBe("Move locked");
  });

  it("reports a spectator's margin from the winner's side", () => {
    const state = toArenaState({
      match: fakeMatch({
        status: "finished",
        phase: "done",
        round: 3,
        totals: [100, 500],
        winner: 1,
      }),
      seat: null,
      clockOffset: 0,
      selectedCard: null,
      history,
      labels,
    });
    expect(state.banner).toEqual({
      title: "Bob wins",
      subtitle: "Margin +$4.00",
    });
  });

  it("shows a forfeited seat as forfeited during an active round", () => {
    const state = toArenaState({
      match: fakeMatch({
        phase: "window",
        windowEnd: 2_100,
        committed: [true, false],
        moves: [
          [pending, pending, pending],
          [{ card: 0, direction: 0, state: 2 }, pending, pending],
        ],
      }),
      seat: 0,
      clockOffset: 0,
      selectedCard: null,
      history,
      labels,
    });
    expect(state.seats[0].status).toBe("Round 1: forfeited");
  });

  it("marks played cards and reports finished results from the local seat's view", () => {
    const revealed = (card: number, direction: number) => ({
      card,
      direction,
      state: MOVE_REVEALED,
    });
    const match = fakeMatch({
      status: "finished",
      phase: "done",
      round: 3,
      cardsUsed: [0b111, 0b011],
      moves: [
        [revealed(0, 0), revealed(1, 1), revealed(2, 0)],
        [revealed(0, 1), revealed(1, 0), pending],
      ],
      roundPnl: [
        [1_200, -300, 500],
        [-1_200, 300, -50_000],
      ],
      totals: [1_400, -50_900],
      winner: 0,
    });
    const state = toArenaState({
      match,
      seat: 1,
      clockOffset: 0,
      selectedCard: null,
      history,
      labels,
    });
    expect(state.banner?.title).toBe("You lose");
    expect(state.results).toHaveLength(3);
    // Display order: opponent (seat 0) first, then the local player (seat 1).
    expect(state.results[0]?.pnlCents).toEqual([1_200, -1_200]);
    expect(state.seats[1].cards.map((c) => c.used)).toEqual([
      true,
      true,
      false,
    ]);
    expect(state.deadlineMs).toBeNull();
  });
});

describe("locked moves", () => {
  it("shows the committed card and side while the round is open", () => {
    const state = toArenaState({
      match: fakeMatch({
        phase: "window",
        committed: [true, true],
        windowEnd: 2_100,
      }),
      seat: 0,
      clockOffset: 0,
      selectedCard: null,
      localMove: { card: 1, direction: 1 },
      history,
      labels,
    });
    expect(state.selectedCard).toBe(1);
    expect(state.lockedMove).toEqual({ index: 1, direction: 1 });
    expect(state.seats[1].status).toBe("BTC short · position open");
    expect(state.series.find((s) => s.highlight)?.symbol).toBe("BTC");
  });

  it("offers no locked move while the player is still choosing", () => {
    const state = toArenaState({
      match: fakeMatch({}),
      seat: 0,
      clockOffset: 0,
      selectedCard: 2,
      localMove: { card: 2, direction: 0 },
      history,
      labels,
    });
    expect(state.lockedMove).toBeNull();
  });
});

describe("helpers", () => {
  it("reads the played-card bitmask", () => {
    expect([...playedMask(fakeMatch({ cardsUsed: [0b101, 0] }), 0)]).toEqual([
      0, 2,
    ]);
  });

  it("describes a revealed move with its PnL", () => {
    const match = fakeMatch({
      moves: [
        [{ card: 1, direction: 1, state: MOVE_REVEALED }, pending, pending],
        [pending, pending, pending],
      ],
      roundPnl: [
        [3_100, 0, 0],
        [0, 0, 0],
      ],
    });
    expect(describeMove(match, 0, 0)).toBe("BTC short +$31.00");
  });

  it("measures basis points against a reference price", () => {
    expect(changeBp(10_100n, 10_000n)).toBe(100);
    expect(changeBp(9_950n, 10_000n)).toBe(-50);
    expect(changeBp(5n, 0n)).toBe(0);
  });

  it("charts from the start snapshot during a window and highlights the picked asset", () => {
    const start = [10_000n, 0n, 0n, 0n, 0n, 0n];
    const match = fakeMatch({
      phase: "window",
      startPrices: [start, start, start],
    });
    const { series } = chartSeries(
      match,
      { prices: [[10_000n, 10_010n, 10_020n]] },
      0,
    );
    const sol = series.find((s) => s.symbol === "SOL");
    expect(sol?.points).toEqual([0, 10, 20]);
    expect(sol?.highlight).toBe(true);
    expect(series.map((s) => s.symbol)).toEqual([
      "SOL",
      "BTC",
      "ETH",
      "BONK",
      "WIF",
    ]);
  });
});

describe("empty seats", () => {
  it("leaves an unclaimed seat's hand empty instead of drawing placeholder cards", () => {
    const state = toArenaState({
      match: fakeMatch({
        status: "open",
        players: [A, PublicKey.default],
      }),
      seat: 0,
      clockOffset: 0,
      selectedCard: null,
      history,
      labels,
    });
    expect(state.seats[0].cards).toEqual([]);
    expect(state.seats[1].cards).toHaveLength(3);
  });
});
