// @vitest-environment node
import { Keypair } from "@solana/web3.js";
import { describe, expect, it } from "vitest";
import {
  createSession,
  forgetMatch,
  loadMove,
  loadMoves,
  loadSession,
  saveMove,
  sessionMatchKeys,
  sessionMatches,
  sessionRecord,
  setSessionKey,
} from "./session";

class MemoryStore {
  private readonly map = new Map<string, string>();
  get length() {
    return this.map.size;
  }
  key(i: number) {
    return [...this.map.keys()][i] ?? null;
  }
  getItem(k: string) {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.map.set(k, v);
  }
  removeItem(k: string) {
    this.map.delete(k);
  }
}

describe("session store", () => {
  const match = Keypair.generate().publicKey;

  it("keeps the session key and each round's secret across reloads", () => {
    const store = new MemoryStore();
    const session = createSession(store, match);
    expect(loadSession(store, match)?.publicKey.equals(session.publicKey)).toBe(
      true,
    );

    const salt = Uint8Array.from({ length: 32 }, (_, i) => 255 - i);
    saveMove(store, match, 1, { card: 2, direction: 1, salt });
    expect(loadMove(store, match, 1)).toEqual({ card: 2, direction: 1, salt });
    expect(loadMove(store, match, 0)).toBeNull();
    expect(sessionMatches(store)).toEqual([match.toBase58()]);

    forgetMatch(store, match);
    expect(loadSession(store, match)).toBeNull();
  });

  it("refuses to save a move without a session and ignores corrupt records", () => {
    const store = new MemoryStore();
    expect(() =>
      saveMove(store, match, 0, {
        card: 0,
        direction: 0,
        salt: new Uint8Array(32),
      }),
    ).toThrow();
    store.setItem(`market-clash:match:${match.toBase58()}`, "{not json");
    expect(loadSession(store, match)).toBeNull();
    expect(loadMove(store, match, 0)).toBeNull();
  });

  it("keeps every candidate move for a round, newest last", () => {
    const store = new MemoryStore();
    const match = Keypair.generate().publicKey;
    createSession(store, match);
    const salt = (n: number) => new Uint8Array(32).fill(n);
    saveMove(store, match, 0, { card: 0, direction: 0, salt: salt(1) });
    saveMove(store, match, 0, { card: 1, direction: 1, salt: salt(2) });
    saveMove(store, match, 0, { card: 1, direction: 1, salt: salt(2) });
    expect(loadMoves(store, match, 0).map((m) => m.card)).toEqual([0, 1]);
    expect(loadMove(store, match, 0)?.salt).toEqual(salt(2));
    expect(loadMoves(store, match, 1)).toEqual([]);
  });

  it("keeps stored moves when the session key is rotated", () => {
    const store = new MemoryStore();
    const match = Keypair.generate().publicKey;
    createSession(store, match);
    saveMove(store, match, 0, {
      card: 2,
      direction: 1,
      salt: new Uint8Array(32).fill(9),
    });
    const fresh = Keypair.generate();
    setSessionKey(store, match, fresh);
    expect(loadSession(store, match)?.publicKey.equals(fresh.publicKey)).toBe(
      true,
    );
    expect(loadMove(store, match, 0)?.card).toBe(2);
  });

  it("reads moves saved in the older single-move format", () => {
    const store = new MemoryStore();
    const match = Keypair.generate().publicKey;
    const session = createSession(store, match);
    const record = JSON.parse(
      store.getItem(`market-clash:match:${match.toBase58()}`) ?? "{}",
    ) as { session: string };
    store.setItem(
      `market-clash:match:${match.toBase58()}`,
      JSON.stringify({
        session: record.session,
        moves: { 0: { card: 1, direction: 0, salt: btoa("x".repeat(32)) } },
      }),
    );
    expect(loadSession(store, match)?.publicKey.equals(session.publicKey)).toBe(
      true,
    );
    expect(loadMoves(store, match, 0)).toHaveLength(1);
  });

  it("survives a null moves map without losing the session key", () => {
    const store = new MemoryStore();
    const session = createSession(store, match);
    const record = JSON.parse(
      store.getItem(`market-clash:match:${match.toBase58()}`) ?? "{}",
    ) as { session: string };
    store.setItem(
      `market-clash:match:${match.toBase58()}`,
      JSON.stringify({ session: record.session, moves: null }),
    );
    expect(loadSession(store, match)?.publicKey.equals(session.publicKey)).toBe(
      true,
    );
    expect(loadMoves(store, match, 0)).toEqual([]);
    expect(loadMove(store, match, 0)).toBeNull();
  });

  it("skips malformed stored moves instead of throwing", () => {
    const store = new MemoryStore();
    createSession(store, match);
    const salt = new Uint8Array(32).fill(5);
    const valid = {
      card: 1,
      direction: 0,
      salt: btoa(String.fromCharCode(...salt)),
    };
    const record = JSON.parse(
      store.getItem(`market-clash:match:${match.toBase58()}`) ?? "{}",
    ) as { session: string };
    store.setItem(
      `market-clash:match:${match.toBase58()}`,
      JSON.stringify({
        session: record.session,
        moves: {
          0: [
            null,
            { card: 9, direction: 0, salt: valid.salt },
            { card: 0, direction: 2, salt: valid.salt },
            { card: 0, direction: 0, salt: "not base64!" },
            { card: 0, direction: 0, salt: btoa("short") },
            valid,
          ],
        },
      }),
    );
    expect(loadMoves(store, match, 0)).toEqual([
      { card: 1, direction: 0, salt },
    ]);
    expect(loadMove(store, match, 0)?.card).toBe(1);
  });

  it("exposes a stable raw record for change detection, and parses match keys", () => {
    const store = new MemoryStore();
    const match = Keypair.generate().publicKey;
    expect(sessionRecord(store, match)).toBeNull();
    createSession(store, match);
    const before = sessionRecord(store, match);
    expect(sessionRecord(store, match)).toBe(before);
    saveMove(store, match, 0, {
      card: 0,
      direction: 0,
      salt: new Uint8Array(32),
    });
    expect(sessionRecord(store, match)).not.toBe(before);

    store.setItem("market-clash:match:not-a-key", "{}");
    expect(sessionMatchKeys(store).map((k) => k.toBase58())).toEqual([
      match.toBase58(),
    ]);
  });
});
