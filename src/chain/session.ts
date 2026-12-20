/**
 * Per-match session keys and move secrets (ADR 0006). A session key can only commit,
 * reveal and request the seed for one seat of one match, so the browser may keep it in
 * local storage. The salt must survive a reload until its reveal, or the round forfeits.
 */

import { Keypair, PublicKey } from "@solana/web3.js";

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

interface StoredMoveJson {
  readonly card: number;
  readonly direction: number;
  readonly salt: string;
}

interface StoredMatch {
  readonly session: string;
  /** Per round, every move this client tried to commit (one older format: a single move). */
  readonly moves: Record<string, unknown>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Enough to survive repeated retries of one round's commit. */
const MAX_CANDIDATES = 8;

const PREFIX = "market-clash:match:";
const key = (match: PublicKey) => `${PREFIX}${match.toBase58()}`;

const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const fromBase64 = (text: string) =>
  Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

function read(store: KeyValueStore, match: PublicKey): StoredMatch | null {
  const raw = store.getItem(key(match));
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || typeof parsed.session !== "string") return null;
    return {
      session: parsed.session,
      // A corrupt moves map must not take the session key down with it.
      moves: isRecord(parsed.moves) ? parsed.moves : {},
    };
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

/** The raw stored record for `match` (a stable snapshot for change detection), or null. */
export function sessionRecord(
  store: KeyValueStore,
  match: PublicKey,
): string | null {
  return store.getItem(key(match));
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

/**
 * Replaces the session key after a successful `rotate_session_key`, keeping every
 * stored move: a salt committed under the old key can still be revealed with the new one.
 */
export function setSessionKey(
  store: KeyValueStore,
  match: PublicKey,
  keypair: Keypair,
): void {
  const record = read(store, match);
  store.setItem(
    key(match),
    JSON.stringify({
      session: toBase64(keypair.secretKey),
      moves: record?.moves ?? {},
    }),
  );
}

const candidatesOf = (record: StoredMatch | null, round: number): unknown[] => {
  const entry = record?.moves[round];
  if (entry === undefined || entry === null) return [];
  return Array.isArray(entry) ? entry : [entry];
};

const toMove = (value: unknown): StoredMove | null => {
  if (!isRecord(value)) return null;
  const { card, direction, salt } = value;
  if (
    typeof card !== "number" ||
    !Number.isInteger(card) ||
    card < 0 ||
    card > 2 ||
    (direction !== 0 && direction !== 1) ||
    typeof salt !== "string"
  )
    return null;
  try {
    const bytes = fromBase64(salt);
    return bytes.length === 32 ? { card, direction, salt: bytes } : null;
  } catch {
    return null;
  }
};

const validMoves = (record: StoredMatch | null, round: number): StoredMove[] =>
  candidatesOf(record, round).flatMap((value) => {
    const move = toMove(value);
    return move ? [move] : [];
  });

/**
 * Saves a move before its commit is sent, so a reload can still reveal it. Earlier
 * moves for the round are kept: a commit whose response was lost may still have landed,
 * and the reveal must use whichever move matches the commitment onchain.
 */
export function saveMove(
  store: KeyValueStore,
  match: PublicKey,
  round: number,
  move: StoredMove,
): void {
  const record = read(store, match);
  if (!record) throw new Error("No session for this match");
  const encoded = toBase64(move.salt);
  const candidates = [
    ...validMoves(record, round).filter((m) => toBase64(m.salt) !== encoded),
    move,
  ]
    .slice(-MAX_CANDIDATES)
    .map((m): StoredMoveJson => ({
      card: m.card,
      direction: m.direction,
      salt: toBase64(m.salt),
    }));
  const moves = { ...record.moves, [round]: candidates };
  store.setItem(key(match), JSON.stringify({ ...record, moves }));
}

/** Every move saved for `round`, oldest first. Invalid entries are skipped. */
export function loadMoves(
  store: KeyValueStore,
  match: PublicKey,
  round: number,
): StoredMove[] {
  return validMoves(read(store, match), round);
}

/** The latest move saved for `round`, or null. */
export function loadMove(
  store: KeyValueStore,
  match: PublicKey,
  round: number,
): StoredMove | null {
  const all = loadMoves(store, match, round);
  return all[all.length - 1] ?? null;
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

/** `sessionMatches` as public keys, skipping any malformed entry. */
export function sessionMatchKeys(
  store: KeyValueStore & { length: number; key(i: number): string | null },
): PublicKey[] {
  return sessionMatches(store).flatMap((address) => {
    try {
      return [new PublicKey(address)];
    } catch {
      return [];
    }
  });
}

export function forgetMatch(store: KeyValueStore, match: PublicKey): void {
  store.removeItem(key(match));
}
