// @vitest-environment node
import { describe, expect, it } from "vitest";
import { Keypair, PublicKey } from "@solana/web3.js";
import type { MatchView } from "@/chain/client";
import { DIRECTION_LONG, DIRECTION_SHORT } from "@/lib/rules";
import {
  PriceTracker,
  chooseLoadout,
  chooseMove,
  joinCandidates,
  mayJoin,
} from "./strategy";

const loadout = [
  { asset: 0, rarity: 0 }, // SOL 20x
  { asset: 1, rarity: 3 }, // BTC 50x
  { asset: 2, rarity: 1 }, // ETH 30x
];
const never = () => 0.99;

describe("chooseMove", () => {
  it("plays the strongest mover × leverage in the direction of the move", () => {
    const momentum = (a: number) => [40, -2, 1][a] ?? null;
    // SOL 40 bp × 20 = 800 beats BTC 2 × 50 = 100 and ETH 1 × 30.
    expect(chooseMove(loadout, new Set(), momentum, never)).toEqual({
      card: 0,
      direction: DIRECTION_LONG,
    });
    const down = (a: number) => [1, -30, 1][a] ?? null;
    expect(chooseMove(loadout, new Set(), down, never)).toEqual({
      card: 1,
      direction: DIRECTION_SHORT,
    });
  });

  it("never plays a card twice", () => {
    const momentum = (a: number) => [40, 0, 5][a] ?? null;
    expect(chooseMove(loadout, new Set([0]), momentum, never).card).toBe(2);
    expect(() =>
      chooseMove(loadout, new Set([0, 1, 2]), momentum, never),
    ).toThrow();
  });

  it("prefers leverage when no prices are known and picks a random side", () => {
    const move = chooseMove(
      loadout,
      new Set(),
      () => null,
      () => 0.1,
    );
    expect(move).toEqual({ card: 1, direction: DIRECTION_LONG });
  });

  it("sometimes fades the move", () => {
    const momentum = () => 10;
    const rolls = [0.1];
    expect(
      chooseMove(loadout, new Set(), momentum, () => rolls.shift() ?? 0.9)
        .direction,
    ).toBe(DIRECTION_SHORT);
  });
});

describe("chooseLoadout", () => {
  it("takes the rarest cards across distinct assets", () => {
    const cards = [
      { asset: 0, rarity: 0, id: "a" },
      { asset: 0, rarity: 2, id: "b" },
      { asset: 1, rarity: 1, id: "c" },
      { asset: 2, rarity: 0, id: "d" },
      { asset: 3, rarity: 0, id: "e" },
    ];
    expect(chooseLoadout(cards).map((c) => c.id)).toEqual(["b", "c", "d"]);
  });

  it("fills with duplicates of an asset when it must", () => {
    const cards = [
      { asset: 0, rarity: 0, id: "a" },
      { asset: 0, rarity: 1, id: "b" },
      { asset: 0, rarity: 2, id: "c" },
    ];
    expect(chooseLoadout(cards).map((c) => c.id)).toEqual(["c", "b", "a"]);
  });
});

describe("mayJoin", () => {
  const bot = Keypair.generate().publicKey;
  const other = Keypair.generate().publicKey;
  const open = (overrides: Partial<MatchView>) =>
    ({
      status: "open",
      creator: other,
      invited: PublicKey.default,
      stakeLamports: 0n,
      createdAt: 1_000,
      ...overrides,
    }) as MatchView;

  it("takes free invitations at once", () => {
    expect(mayJoin(open({ invited: bot }), bot, 1_000, 45)).toBe(true);
  });

  it("never takes a staked match, even when invited", () => {
    expect(
      mayJoin(open({ invited: bot, stakeLamports: 1n }), bot, 1_000, 45),
    ).toBe(false);
  });

  it("takes an open match only after it waited, and only if enabled", () => {
    expect(mayJoin(open({}), bot, 1_030, 45)).toBe(false);
    expect(mayJoin(open({}), bot, 1_045, 45)).toBe(true);
    expect(mayJoin(open({}), bot, 9_999, 0)).toBe(false);
  });

  it("leaves other players' invitations and its own matches alone", () => {
    expect(mayJoin(open({ invited: other }), bot, 9_999, 45)).toBe(false);
    expect(mayJoin(open({ creator: bot }), bot, 9_999, 45)).toBe(false);
    expect(mayJoin(open({ status: "ready" }), bot, 9_999, 45)).toBe(false);
  });
});

describe("joinCandidates", () => {
  const bot = Keypair.generate().publicKey;
  const other = Keypair.generate().publicKey;
  const open = (createdAt: number, overrides: Partial<MatchView> = {}) =>
    ({
      status: "open",
      creator: other,
      invited: PublicKey.default,
      stakeLamports: 0n,
      createdAt,
      ...overrides,
    }) as MatchView;

  it("puts invitations before open seats, then the oldest open seat first", () => {
    const openNew = open(2_000);
    const openOld = open(1_000);
    const invited = open(3_000, { invited: bot });
    expect(joinCandidates([openNew, openOld, invited], bot, 3_000, 45)).toEqual(
      [invited, openOld, openNew],
    );
  });

  it("drops matches the bot may not join", () => {
    const staked = open(1_000, { invited: bot, stakeLamports: 1n });
    const recent = open(2_980);
    const otherInvite = open(1_000, { invited: other });
    expect(
      joinCandidates([staked, recent, otherInvite], bot, 3_000, 45),
    ).toEqual([]);
  });
});

describe("PriceTracker", () => {
  it("reports the change over the lookback window in basis points", () => {
    const prices = new PriceTracker(60_000, 20_000);
    expect(prices.momentumBp(0)).toBeNull();
    prices.record(0, 100_000n, 0);
    prices.record(0, 100_000n, 10_000);
    prices.record(0, 100_500n, 25_000);
    // The 0 ms sample is outside the 20 s lookback; 10 s -> 25 s is +50 bp.
    expect(prices.momentumBp(0)).toBe(50);
    prices.record(0, 99_000n, 90_000);
    expect(prices.momentumBp(0)).toBeNull();
  });
});
