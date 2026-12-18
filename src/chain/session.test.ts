// @vitest-environment node
import { Keypair } from "@solana/web3.js";
import { describe, expect, it } from "vitest";
import {
  createSession,
  forgetMatch,
  loadMove,
  loadSession,
  saveMove,
  sessionMatches,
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
});
