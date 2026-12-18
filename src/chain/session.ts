/**
 * Per-match session keys and move secrets (ADR 0006). A session key can only commit,
 * reveal and request the seed for one seat of one match, so the browser may keep it in
 * local storage. The salt must survive a reload until its reveal, or the round forfeits.
 */

import { Keypair, type PublicKey } from "@solana/web3.js";

/** The subset of `Storage` used here, so tests and Node can supply their own. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface StoredMove {
  readonly card: number;
  readonly direction: number;
  readonly salt: Uint8Array;
}

interface StoredMatch {
  readonly session: string;
  readonly moves: Record<
    string,
    { card: number; direction: number; salt: string }
  >;
}

const PREFIX = "market-clash:match:";
const key = (match: PublicKey) => `${PREFIX}${match.toBase58()}`;

const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const fromBase64 = (text: string) =>
  Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

function read(store: KeyValueStore, match: PublicKey): StoredMatch | null {
  const raw = store.getItem(key(match));
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as StoredMatch;
    return typeof parsed.session === "string" &&
      typeof parsed.moves === "object"
      ? parsed
      : null;
  } catch {
    return null;
  }
}

/** Stores a fresh session key for `match` (before the create/join transaction). */
export function createSession(store: KeyValueStore, match: PublicKey): Keypair {
  const keypair = Keypair.generate();
  const record: StoredMatch = {
    session: toBase64(keypair.secretKey),
    moves: {},
  };
  store.setItem(key(match), JSON.stringify(record));
  return keypair;
}

export function loadSession(
  store: KeyValueStore,
  match: PublicKey,
): Keypair | null {
  const record = read(store, match);
  if (!record) return null;
  try {
    return Keypair.fromSecretKey(fromBase64(record.session));
  } catch {
    return null;
  }
}

/** Saves a committed move; call before sending the commit so a reload can still reveal. */
export function saveMove(
  store: KeyValueStore,
  match: PublicKey,
  round: number,
  move: StoredMove,
): void {
  const record = read(store, match);
  if (!record) throw new Error("No session for this match");
  const moves = {
    ...record.moves,
    [round]: {
      card: move.card,
      direction: move.direction,
      salt: toBase64(move.salt),
    },
  };
  store.setItem(key(match), JSON.stringify({ ...record, moves }));
}

export function loadMove(
  store: KeyValueStore,
  match: PublicKey,
  round: number,
): StoredMove | null {
  const move = read(store, match)?.moves[round];
  return move
    ? {
        card: move.card,
        direction: move.direction,
        salt: fromBase64(move.salt),
      }
    : null;
}

/** Matches this browser holds a session for, newest first by insertion. */
export function sessionMatches(
  store: KeyValueStore & { length: number; key(i: number): string | null },
): string[] {
  const found: string[] = [];
  for (let i = 0; i < store.length; i += 1) {
    const k = store.key(i);
    if (k?.startsWith(PREFIX)) found.push(k.slice(PREFIX.length));
  }
  return found;
}

export function forgetMatch(store: KeyValueStore, match: PublicKey): void {
  store.removeItem(key(match));
}
