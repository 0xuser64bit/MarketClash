/**
 * The transactions this browser sent, per match, for the proof page. They are kept in
 * local storage so the list outlives the match room and a reload. It is only a record
 * for display: nothing decides anything from it.
 */

import type { KeyValueStore } from "./session";
import { ER_VALIDATORS, type ErValidator } from "./validators";

export interface ActivityEntry {
  readonly id: number;
  readonly label: string;
  /** null = Solana devnet; otherwise the ER validator the transaction ran on. */
  readonly validator: ErValidator | null;
  readonly signature: string | null;
  readonly ms: number;
  readonly ok: boolean;
}

/** Outside the `market-clash:match:` prefix, which lists the matches with a session. */
const KEY = "market-clash:activity";

/**
 * Entries kept across all matches. A match sends about ten; the cap keeps this list from
 * crowding out the session keys and move salts that share the same storage.
 */
export const MAX_ACTIVITY = 200;

interface StoredEntry {
  readonly match: string;
  readonly id: number;
  readonly label: string;
  /** Validator id, or null for Solana. */
  readonly validator: string | null;
  readonly signature: string | null;
  readonly ms: number;
  readonly ok: boolean;
}

const SIGNATURE = /^[1-9A-HJ-NP-Za-km-z]{64,88}$/;

function isStoredEntry(value: unknown): value is StoredEntry {
  if (typeof value !== "object" || value === null) return false;
  const e = value as Record<string, unknown>;
  return (
    typeof e.match === "string" &&
    Number.isSafeInteger(e.id) &&
    typeof e.label === "string" &&
    (e.validator === null ||
      ER_VALIDATORS.some((validator) => validator.id === e.validator)) &&
    (e.signature === null ||
      (typeof e.signature === "string" && SIGNATURE.test(e.signature))) &&
    typeof e.ms === "number" &&
    Number.isFinite(e.ms) &&
    typeof e.ok === "boolean"
  );
}

/** Every valid stored entry, newest first. Corrupt data reads as nothing. */
function parse(record: string | null): StoredEntry[] {
  if (!record) return [];
  try {
    const parsed: unknown = JSON.parse(record);
    return Array.isArray(parsed) ? parsed.filter(isStoredEntry) : [];
  } catch {
    return [];
  }
}

/** The raw stored list (a stable snapshot for change detection), or null. */
export function activityRecord(store: KeyValueStore): string | null {
  return store.getItem(KEY);
}

/** The entries of one match in a stored list, newest first. */
export function matchActivity(
  record: string | null,
  match: string,
): ActivityEntry[] {
  return parse(record)
    .filter((e) => e.match === match)
    .map(({ id, label, validator, signature, ms, ok }) => ({
      id,
      label,
      validator: ER_VALIDATORS.find((v) => v.id === validator) ?? null,
      signature,
      ms,
      ok,
    }));
}

/** Adds a sent transaction to its match's list, dropping the oldest past the cap. */
export function saveActivity(
  store: KeyValueStore,
  match: string,
  entry: Omit<ActivityEntry, "id">,
): void {
  const entries = parse(store.getItem(KEY));
  const added: StoredEntry = {
    match,
    id: (entries[0]?.id ?? 0) + 1,
    label: entry.label,
    validator: entry.validator?.id ?? null,
    signature: entry.signature,
    ms: entry.ms,
    ok: entry.ok,
  };
  store.setItem(
    KEY,
    JSON.stringify([added, ...entries].slice(0, MAX_ACTIVITY)),
  );
}
