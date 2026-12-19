// @vitest-environment node
import {
  type Connection,
  Keypair,
  PublicKey,
  type Transaction,
} from "@solana/web3.js";
import { describe, expect, it } from "vitest";
import type { MatchView } from "./client";
import {
  canJoin,
  cancelMatch,
  createMatch,
  joinMatch,
  newMatchNonce,
} from "./lobby";
import { matchPda, programFor } from "./program";
import { type KeyValueStore, loadSession } from "./session";
import type { TransactionSigner } from "./tx";

const A = new PublicKey("8ttfqCTZUd2cynZsUhrrGxJU873zeJCgiGTZWJCxk83d");
const B = new PublicKey("9XvWmQJ3LhWn9N2BPJPSh2XrjPeVRpGSqMBJqzkwQuY4");
const C = new PublicKey("MUS3hc9TCw4cGC12vHNoYcCGzJG1txjgQLZWVoeNHNd");

const program = programFor({} as Connection);

const openMatch = (overrides: Partial<MatchView>) =>
  ({
    status: "open",
    creator: A,
    invited: PublicKey.default,
    ...overrides,
  }) as MatchView;

function memoryStore(): KeyValueStore & {
  length: number;
  key(i: number): string | null;
} {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    key: (i: number) => [...data.keys()][i] ?? null,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

function capture(owner: Keypair) {
  const sent: Transaction[] = [];
  const signer: TransactionSigner = {
    publicKey: owner.publicKey,
    signTransaction: (tx) => {
      tx.partialSign(owner);
      sent.push(tx);
      return Promise.resolve(tx);
    },
  };
  const connection = {
    getLatestBlockhash: () =>
      Promise.resolve({
        blockhash: "11111111111111111111111111111111",
        lastValidBlockHeight: 1,
      }),
    simulateTransaction: () => Promise.resolve({ value: { err: null } }),
    sendRawTransaction: () => Promise.resolve("sig"),
    confirmTransaction: () => Promise.resolve({ value: { err: null } }),
  } as unknown as Connection;
  return { sent, signer, connection };
}

const loadout = [0, 1, 2].map(() => ({
  mint: Keypair.generate().publicKey,
  tokenAccount: Keypair.generate().publicKey,
}));

describe("lobby rules", () => {
  it("lets anyone but the creator join an open match", () => {
    expect(canJoin(openMatch({}), B)).toBe(true);
    expect(canJoin(openMatch({}), A)).toBe(false);
    expect(canJoin(openMatch({}), null)).toBe(false);
    expect(canJoin(openMatch({ status: "ready" }), B)).toBe(false);
  });

  it("restricts invitation matches to the invited wallet", () => {
    expect(canJoin(openMatch({ invited: B }), B)).toBe(true);
    expect(canJoin(openMatch({ invited: B }), C)).toBe(false);
  });

  it("makes distinct nonces within one millisecond", () => {
    expect(newMatchNonce(1_000, () => 0)).toBe(1_024_000n);
    expect(newMatchNonce(1_000, () => 5)).toBe(1_024_005n);
    expect(newMatchNonce(1_000, () => 0xffff)).toBe(1_025_023n);
  });
});

describe("lobby transactions", () => {
  it("stores the session key before creating the match", async () => {
    const owner = Keypair.generate();
    const { sent, signer, connection } = capture(owner);
    const store = memoryStore();
    const { address } = await createMatch(
      program,
      connection,
      signer,
      store,
      {
        windowSecs: 20,
        stakeLamports: 0n,
        invited: null,
        validator: C,
        loadout,
      },
      7n,
    );
    expect(address.equals(matchPda(owner.publicKey, 7n))).toBe(true);
    const session = loadSession(store, address);
    expect(session).not.toBeNull();
    expect(sent).toHaveLength(1);
    expect(
      sent[0]?.instructions[0]?.data.includes(
        Buffer.from(session?.publicKey.toBytes() ?? []),
      ),
    ).toBe(true);
  });

  it("joins and delegates in one transaction", async () => {
    const owner = Keypair.generate();
    const { sent, signer, connection } = capture(owner);
    const match = openMatch({
      address: matchPda(A, 3n),
      nonce: 3n,
      matchId: 9n,
    });
    await joinMatch(program, connection, signer, memoryStore(), match, loadout);
    expect(sent[0]?.instructions).toHaveLength(2);
  });

  it("cancels as the creator, against the match's own account", async () => {
    const owner = Keypair.generate();
    const { sent, signer, connection } = capture(owner);
    const address = matchPda(owner.publicKey, 4n);
    await cancelMatch(
      program,
      connection,
      signer,
      openMatch({ address, creator: owner.publicKey, nonce: 4n }),
    );
    const keys = sent[0]?.instructions[0]?.keys.map((k) => k.pubkey);
    expect(keys?.[0]?.equals(owner.publicKey)).toBe(true);
    expect(keys?.[1]?.equals(address)).toBe(true);
  });

  it("refuses a loadout of the wrong size", async () => {
    const { signer, connection } = capture(Keypair.generate());
    await expect(
      joinMatch(
        program,
        connection,
        signer,
        memoryStore(),
        openMatch({}),
        loadout.slice(1),
      ),
    ).rejects.toThrow("Pick 3 cards");
  });
});
