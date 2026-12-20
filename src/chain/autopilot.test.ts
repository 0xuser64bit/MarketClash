// @vitest-environment node
import { Keypair, PublicKey } from "@solana/web3.js";
import { describe, expect, it } from "vitest";
import {
  AttemptGate,
  autoActionIx,
  nextAutoAction,
  planAutoAction,
  revealableMove,
  secondsLeft,
} from "./autopilot";
import { commitmentHash } from "./commitment";
import { MOVE_PENDING, MOVE_REVEALED, type MatchView } from "./client";
import { programFor } from "./program";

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
    commitments: [new Uint8Array(32), new Uint8Array(32)],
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

describe("autoActionIx", () => {
  const program = programFor({} as never);
  const actor = k();
  const address = k();

  it("builds the instruction for each action, signed by the actor", async () => {
    for (const action of [
      { kind: "requestSeed" },
      { kind: "advance", reason: "test" },
      { kind: "finish" },
    ] as const) {
      const ix = await autoActionIx(program, actor, address, action, null);
      expect(
        ix?.keys.some((key) => key.pubkey.equals(actor) && key.isSigner),
      ).toBe(true);
    }
  });

  it("reveals only with a stored move", async () => {
    const reveal = { kind: "reveal", round: 1 } as const;
    expect(autoActionIx(program, actor, address, reveal, null)).toBeNull();
    const ix = await autoActionIx(program, actor, address, reveal, {
      card: 2,
      direction: 1,
      salt: new Uint8Array(32).fill(7),
    });
    expect(ix?.data.includes(Buffer.from(new Uint8Array(32).fill(7)))).toBe(
      true,
    );
  });
});

describe("AttemptGate", () => {
  it("lets a key through once per gap", () => {
    const gate = new AttemptGate();
    expect(gate.tryNow("a", 1_000, 0)).toBe(true);
    expect(gate.tryNow("a", 1_000, 500)).toBe(false);
    expect(gate.tryNow("b", 1_000, 500)).toBe(true);
    expect(gate.tryNow("a", 1_000, 1_000)).toBe(true);
  });
});

describe("planAutoAction", () => {
  const salt = (n: number) => new Uint8Array(32).fill(n);

  it("reveals with the stored move that matches the onchain commitment", async () => {
    const m = match({
      phase: "window",
      windowEnd: 600,
      committed: [true, true],
    });
    const move = { card: 1, direction: 0, salt: salt(3) };
    const hash = await commitmentHash(m.address, 0, 0, 1, 0, move.salt);
    const committed = {
      ...m,
      commitments: [hash, new Uint8Array(32)],
    } as MatchView;
    await expect(
      planAutoAction({
        match: committed,
        seat: 0,
        now: 600,
        candidates: [move],
      }),
    ).resolves.toEqual({ action: { kind: "reveal", round: 0 }, move });
  });

  it("advances a closed window when no stored move matches the commitment", async () => {
    const m = match({
      phase: "window",
      windowEnd: 600,
      committed: [true, true],
    });
    const stale = { card: 1, direction: 0, salt: salt(3) };
    await expect(
      planAutoAction({
        match: m,
        seat: 0,
        now: 600,
        candidates: [stale],
      }),
    ).resolves.toEqual({
      action: { kind: "advance", reason: "close the price window" },
      move: null,
    });
  });
});

describe("revealableMove", () => {
  it("picks the stored move that matches the commitment onchain", async () => {
    const salt = (n: number) => new Uint8Array(32).fill(n);
    const first = { card: 0, direction: 0, salt: salt(1) };
    const retry = { card: 2, direction: 1, salt: salt(2) };
    const m = match({ round: 1 });
    // The first commit landed; its response was lost and the player retried.
    const landed = await commitmentHash(m.address, 1, 0, 0, 0, salt(1));
    const committed = {
      ...m,
      commitments: [landed, new Uint8Array(32)],
    } as MatchView;
    await expect(revealableMove(committed, 0, [first, retry])).resolves.toBe(
      first,
    );
    await expect(revealableMove(committed, 0, [retry])).resolves.toBeNull();
  });
});
