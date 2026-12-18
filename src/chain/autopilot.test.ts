// @vitest-environment node
import { Keypair, PublicKey } from "@solana/web3.js";
import { describe, expect, it } from "vitest";
import { nextAutoAction, secondsLeft } from "./autopilot";
import { MOVE_PENDING, MOVE_REVEALED, type MatchView } from "./client";

const k = () => Keypair.generate().publicKey;
const pending = () =>
  [0, 1, 2].map(() => ({ card: 0, direction: 0, state: MOVE_PENDING }));

function match(overrides: Partial<MatchView>): MatchView {
  return {
    address: k(),
    creator: k(),
    nonce: 1n,
    matchId: 1n,
    status: "active",
    validator: k(),
    invited: PublicKey.default,
    stakeLamports: 0n,
    windowSecs: 20,
    createdAt: 0,
    players: [k(), k()],
    sessionKeys: [k(), k()],
    loadouts: [[], []],
    seed: new Uint8Array(32),
    vrfRequestedAt: 100,
    delegatedAt: 100,
    events: [0, 0, 0],
    round: 0,
    phase: "commit",
    phaseDeadline: 1_000,
    windowEnd: 0,
    committed: [false, false],
    moves: [pending(), pending()],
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
    ...overrides,
  };
}

describe("nextAutoAction", () => {
  it("requests the seed once delegated, and retries only after the retry delay", () => {
    expect(
      nextAutoAction({
        match: match({ status: "ready" }),
        seat: 0,
        now: 0,
        canReveal: false,
      }),
    ).toEqual({ kind: "requestSeed" });
    expect(
      nextAutoAction({
        match: match({ status: "ready" }),
        seat: null,
        now: 0,
        canReveal: false,
      }),
    ).toBeNull();
    const waiting = match({
      status: "awaitingSeed",
      vrfRequestedAt: 100,
      delegatedAt: 90,
    });
    expect(
      nextAutoAction({ match: waiting, seat: 1, now: 110, canReveal: false }),
    ).toBeNull();
    expect(
      nextAutoAction({ match: waiting, seat: 1, now: 115, canReveal: false }),
    ).toEqual({ kind: "requestSeed" });
    expect(
      nextAutoAction({ match: waiting, seat: null, now: 211, canReveal: false })
        ?.kind,
    ).toBe("advance");
  });

  it("waits for the player's commit, then cranks after the deadline", () => {
    const m = match({ phase: "commit", phaseDeadline: 500 });
    expect(
      nextAutoAction({ match: m, seat: 0, now: 500, canReveal: false }),
    ).toBeNull();
    expect(
      nextAutoAction({ match: m, seat: 0, now: 501, canReveal: false })?.kind,
    ).toBe("advance");
  });

  it("reveals at the window close so the closing price is taken on time", () => {
    const m = match({
      phase: "window",
      windowEnd: 600,
      committed: [true, true],
    });
    expect(
      nextAutoAction({ match: m, seat: 0, now: 599, canReveal: true }),
    ).toBeNull();
    expect(
      nextAutoAction({ match: m, seat: 0, now: 600, canReveal: true }),
    ).toEqual({ kind: "reveal", round: 0 });
    expect(
      nextAutoAction({ match: m, seat: 0, now: 600, canReveal: false })?.kind,
    ).toBe("advance");
    expect(
      nextAutoAction({ match: m, seat: null, now: 600, canReveal: false })
        ?.kind,
    ).toBe("advance");
  });

  it("does not reveal twice and cranks a missing opponent after the reveal deadline", () => {
    const revealed = match({
      phase: "reveal",
      phaseDeadline: 700,
      committed: [true, true],
      moves: [
        [
          { card: 0, direction: 1, state: MOVE_REVEALED },
          ...pending().slice(1),
        ],
        pending(),
      ],
    });
    expect(
      nextAutoAction({ match: revealed, seat: 0, now: 650, canReveal: true }),
    ).toBeNull();
    expect(
      nextAutoAction({ match: revealed, seat: 0, now: 701, canReveal: true })
        ?.kind,
    ).toBe("advance");
    expect(
      nextAutoAction({ match: revealed, seat: 1, now: 650, canReveal: true }),
    ).toEqual({ kind: "reveal", round: 0 });
  });

  it("returns a finished or voided match to Solana", () => {
    expect(
      nextAutoAction({
        match: match({ status: "finished", phase: "done" }),
        seat: null,
        now: 0,
        canReveal: false,
      }),
    ).toEqual({ kind: "finish" });
    expect(
      nextAutoAction({
        match: match({ status: "voided", phase: "done" }),
        seat: 0,
        now: 0,
        canReveal: false,
      }),
    ).toEqual({ kind: "finish" });
  });
});

describe("secondsLeft", () => {
  it("counts to the window end during the window, else to the phase deadline", () => {
    expect(secondsLeft(match({ phase: "window", windowEnd: 120 }), 100)).toBe(
      20,
    );
    expect(
      secondsLeft(match({ phase: "commit", phaseDeadline: 130 }), 100),
    ).toBe(30);
    expect(
      secondsLeft(match({ phase: "commit", phaseDeadline: 90 }), 100),
    ).toBe(0);
  });
});
