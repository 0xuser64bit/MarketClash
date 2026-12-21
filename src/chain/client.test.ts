// @vitest-environment node
import { BN } from "@anchor-lang/core";
import {
  DELEGATION_PROGRAM_ID,
  delegationRecordPdaFromDelegatedAccount,
} from "@magicblock-labs/ephemeral-rollups-sdk";
import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import { describe, expect, it } from "vitest";
import {
  MATCH_OFFSETS,
  MOVE_REVEALED,
  PROGRAM_IDENTITY,
  commitMoveIx,
  createMatchIx,
  decodeMatch,
  delegateMatchIx,
  fetchMatchesByAddress,
  watchMatches,
  joinMatchIx,
  requestSeedIx,
  rewardEligible,
  settleMatchIx,
} from "./client";
import { FEED_KEYS } from "./oracle";
import {
  EPHEMERAL_VRF_QUEUE,
  PROGRAM_ID,
  cardPda,
  matchPda,
  profilePda,
  programFor,
  vaultPda,
} from "./program";

const program = programFor(new Connection("http://127.0.0.1:1"));
const key = () => Keypair.generate().publicKey;

describe("instruction builders", () => {
  const creator = key();
  const loadout = [0, 1, 2].map(() => ({ mint: key(), tokenAccount: key() }));

  it("create_match names its PDAs and passes the loadout as card/token pairs", async () => {
    const ix = await createMatchIx(program, {
      creator,
      nonce: 9n,
      windowSecs: 20,
      stakeLamports: 10_000_000n,
      invited: PublicKey.default,
      validator: key(),
      sessionKey: key(),
      loadout,
    });
    const match = matchPda(creator, 9n);
    const keys = ix.keys.map((k) => k.pubkey.toBase58());
    expect(ix.programId.equals(PROGRAM_ID)).toBe(true);
    expect(keys.slice(0, 5)).toEqual(
      [creator, profilePda(creator), keys[2], match, vaultPda(match)].map(
        String,
      ),
    );
    expect(keys.slice(-6)).toEqual(
      loadout.flatMap((c) => [
        cardPda(c.mint).toBase58(),
        c.tokenAccount.toBase58(),
      ]),
    );
    expect(ix.keys[0]?.isSigner).toBe(true);
  });

  it("join_match and delegate_match target the same match", async () => {
    const opponent = key();
    const match = matchPda(creator, 3n);
    const join = await joinMatchIx(program, {
      opponent,
      matchAccount: match,
      matchId: 12n,
      sessionKey: key(),
      loadout,
    });
    const delegate = await delegateMatchIx(program, opponent, creator, 3n);
    expect(join.keys[2]?.pubkey.equals(match)).toBe(true);
    const delegateKeys = delegate.keys.map((k) => k.pubkey.toBase58());
    expect(delegateKeys).toContain(match.toBase58());
    expect(delegateKeys).toContain(
      delegationRecordPdaFromDelegatedAccount(match).toBase58(),
    );
    expect(delegateKeys).toContain(DELEGATION_PROGRAM_ID.toBase58());
  });

  it("request_seed uses the ephemeral VRF queue and the program identity", async () => {
    const ix = await requestSeedIx(program, key(), key());
    const keys = ix.keys.map((k) => k.pubkey.toBase58());
    expect(keys).toContain(EPHEMERAL_VRF_QUEUE.toBase58());
    expect(keys).toContain(PROGRAM_IDENTITY.toBase58());
  });

  it("moves carry the six price feeds as read-only accounts", async () => {
    const ix = await commitMoveIx(program, key(), key(), 0, new Uint8Array(32));
    const feeds = ix.keys.slice(2);
    expect(feeds.map((k) => k.pubkey.toBase58())).toEqual(
      FEED_KEYS.map(String),
    );
    expect(feeds.every((k) => !k.isWritable && !k.isSigner)).toBe(true);
  });

  it("settle_match pays the stored players and their profiles", async () => {
    const players = [key(), key()] as const;
    const ix = await settleMatchIx(program, key(), key(), players);
    const keys = ix.keys.map((k) => k.pubkey.toBase58());
    expect(keys.slice(3, 7)).toEqual(
      [
        players[0],
        players[1],
        profilePda(players[0]),
        profilePda(players[1]),
      ].map(String),
    );
  });
});

describe("match decoding", () => {
  it("round-trips the account and keeps the filter offsets in sync", async () => {
    const creator = key();
    const invitee = key();
    const players = [key(), key()];
    const zeroPrices = () => Array.from({ length: 6 }, () => new BN(0));
    const snapshot = { mint: key(), asset: 1, rarity: 2 };
    const data = await program.coder.accounts.encode("match", {
      creator,
      nonce: new BN(5),
      matchId: new BN(77),
      bump: 254,
      vaultBump: 253,
      status: { active: {} },
      validator: key(),
      invited: invitee,
      stakeLamports: new BN(10_000_000),
      windowSecs: 20,
      createdAt: new BN(1_766_000_000),
      players,
      sessionKeys: [key(), key()],
      loadouts: [Array(3).fill(snapshot), Array(3).fill(snapshot)],
      seed: Array(32).fill(7),
      vrfNonce: new BN(1),
      vrfRequestedAt: new BN(0),
      delegatedAt: new BN(0),
      events: [1, 2, 3],
      round: 1,
      phase: { window: {} },
      phaseDeadline: new BN(1_766_000_030),
      windowEnd: new BN(1_766_000_020),
      commitments: [Array(32).fill(0), Array(32).fill(0)],
      committed: [true, false],
      moves: [
        Array(3).fill({ card: 0, direction: 1, state: 1 }),
        Array(3).fill({ card: 0, direction: 0, state: 0 }),
      ],
      startPrices: [zeroPrices(), zeroPrices(), zeroPrices()],
      endPrices: [zeroPrices(), zeroPrices(), zeroPrices()],
      roundPnl: [
        [new BN(-500), new BN(0), new BN(0)],
        [new BN(500), new BN(0), new BN(0)],
      ],
      totals: [new BN(-500), new BN(500)],
      roundWins: [0, 1],
      cardsUsed: [1, 1],
      winner: 255,
      finishedAt: new BN(0),
      settled: false,
      rewardClaimed: false,
    });
    expect(data[MATCH_OFFSETS.status]).toBe(3);
    expect(
      data.subarray(MATCH_OFFSETS.invited, MATCH_OFFSETS.invited + 32),
    ).toEqual(invitee.toBuffer());
    expect(
      data.subarray(MATCH_OFFSETS.playerOne, MATCH_OFFSETS.playerOne + 32),
    ).toEqual(players[0]?.toBuffer());
    expect(
      data.subarray(MATCH_OFFSETS.playerTwo, MATCH_OFFSETS.playerTwo + 32),
    ).toEqual(players[1]?.toBuffer());

    const view = decodeMatch(program, matchPda(creator, 5n), data);
    expect(view.status).toBe("active");
    expect(view.phase).toBe("window");
    expect(view.matchId).toBe(77n);
    expect(view.totals).toEqual([-500, 500]);
    expect(view.loadouts[1]?.[2]?.rarity).toBe(2);
    expect(view.creator.equals(creator)).toBe(true);
    expect(view.commitments[0]).toEqual(new Uint8Array(32));
  });

  it("refuses match data that does not sit at its own PDA", async () => {
    const creator = key();
    const data = await encodeMatch(creator, 5n);
    expect(() => decodeMatch(program, key(), data)).toThrow(
      "Not a market_clash match account",
    );
  });
});

function encodeMatch(creator: PublicKey, nonce: bigint): Promise<Buffer> {
  const zeroPrices = () => Array.from({ length: 6 }, () => new BN(0));
  const snapshot = { mint: key(), asset: 0, rarity: 0 };
  return program.coder.accounts.encode("match", {
    creator,
    nonce: new BN(nonce.toString()),
    matchId: new BN(1),
    bump: 255,
    vaultBump: 255,
    status: { ready: {} },
    validator: key(),
    invited: PublicKey.default,
    stakeLamports: new BN(0),
    windowSecs: 10,
    createdAt: new BN(1),
    players: [key(), key()],
    sessionKeys: [key(), key()],
    loadouts: [Array(3).fill(snapshot), Array(3).fill(snapshot)],
    seed: Array(32).fill(0),
    vrfNonce: new BN(0),
    vrfRequestedAt: new BN(0),
    delegatedAt: new BN(0),
    events: [0, 0, 0],
    round: 0,
    phase: { commit: {} },
    phaseDeadline: new BN(0),
    windowEnd: new BN(0),
    commitments: [Array(32).fill(0), Array(32).fill(0)],
    committed: [false, false],
    moves: [
      Array(3).fill({ card: 0, direction: 0, state: 0 }),
      Array(3).fill({ card: 0, direction: 0, state: 0 }),
    ],
    startPrices: [zeroPrices(), zeroPrices(), zeroPrices()],
    endPrices: [zeroPrices(), zeroPrices(), zeroPrices()],
    roundPnl: [
      [new BN(0), new BN(0), new BN(0)],
      [new BN(0), new BN(0), new BN(0)],
    ],
    totals: [new BN(0), new BN(0)],
    roundWins: [0, 0],
    cardsUsed: [0, 0],
    winner: 255,
    finishedAt: new BN(0),
    settled: false,
    rewardClaimed: false,
  });
}

describe("rewardEligible", () => {
  const revealed = { card: 0, direction: 0, state: MOVE_REVEALED };
  const pending = { card: 0, direction: 0, state: 0 };
  const base = {
    status: "finished",
    winner: 0,
    moves: [
      [revealed, pending, pending],
      [revealed, pending, pending],
    ],
  };
  it("requires a decisive finished match where both seats revealed a move", () => {
    expect(rewardEligible(base as never)).toBe(true);
    expect(
      rewardEligible({
        ...base,
        moves: [
          [revealed, pending, pending],
          [pending, pending, pending],
        ],
      } as never),
    ).toBe(false);
    expect(rewardEligible({ ...base, winner: 2 } as never)).toBe(false);
    expect(rewardEligible({ ...base, winner: 255 } as never)).toBe(false);
    expect(rewardEligible({ ...base, status: "voided" } as never)).toBe(false);
    expect(rewardEligible({ ...base, status: "active" } as never)).toBe(false);
  });
});

describe("fetchMatchesByAddress", () => {
  it("decodes base and delegated copies and skips other accounts", async () => {
    const creator = key();
    const real = matchPda(creator, 1n);
    const data = await encodeMatch(creator, 1n);
    // Base copy, delegated copy, foreign owner, missing, and a delegated account
    // carrying the same data at an address that is not the match PDA.
    const addresses = [real, real, key(), key(), key()];
    const owners = [
      PROGRAM_ID,
      DELEGATION_PROGRAM_ID,
      key(),
      undefined,
      DELEGATION_PROGRAM_ID,
    ];
    const connection = {
      getMultipleAccountsInfo: (keys: PublicKey[]) =>
        Promise.resolve(
          keys.map((_, i) => (owners[i] ? { owner: owners[i], data } : null)),
        ),
    } as unknown as Connection;

    const found = await fetchMatchesByAddress(program, connection, addresses);

    expect(found.map((f) => f.location)).toEqual(["base", "delegated"]);
    expect(found[1]?.view.address.equals(real)).toBe(true);
    expect(found[0]?.view.status).toBe("ready");
  });
});

describe("watchMatches", () => {
  it("subscribes with the invitee filter and passes on decoded matches only", async () => {
    const creator = key();
    const invitee = key();
    const real = matchPda(creator, 1n);
    const data = await encodeMatch(creator, 1n);
    let listener:
      | ((update: {
          accountId: PublicKey;
          accountInfo: { data: Buffer };
        }) => void)
      | undefined;
    let options: { filters: { memcmp: { offset: number; bytes: string } }[] };
    let removed: number | undefined;
    const connection = {
      onProgramAccountChange: (
        program: PublicKey,
        callback: typeof listener,
        opts: typeof options,
      ) => {
        expect(program.equals(PROGRAM_ID)).toBe(true);
        listener = callback;
        options = opts;
        return 7;
      },
      removeProgramAccountChangeListener: (id: number) => {
        removed = id;
        return Promise.resolve();
      },
    } as unknown as Connection;
    const seen: string[] = [];

    const stop = watchMatches(
      program,
      connection,
      { status: "open", invited: invitee },
      (match) => seen.push(match.address.toBase58()),
    );
    expect(
      options!.filters.find((f) => f.memcmp.offset === MATCH_OFFSETS.invited)
        ?.memcmp.bytes,
    ).toBe(invitee.toBase58());
    listener!({ accountId: real, accountInfo: { data } });
    // The same bytes away from the match PDA are not a match.
    listener!({ accountId: key(), accountInfo: { data } });
    listener!({ accountId: real, accountInfo: { data: Buffer.alloc(8) } });
    stop();

    expect(seen).toEqual([real.toBase58()]);
    expect(removed).toBe(7);
  });
});
