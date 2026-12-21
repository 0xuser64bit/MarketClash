import { env } from "@/env";

/**
 * The configured house bots, in order: `NEXT_PUBLIC_HOUSE_BOT` first, then any
 * comma-separated addresses in `NEXT_PUBLIC_HOUSE_BOTS`. Duplicates are dropped.
 */
export function parseHouseBotKeys(
  single: string | undefined,
  many: string | undefined,
): string[] {
  const keys = [single, ...(many?.split(",") ?? [])]
    .map((key) => key?.trim() ?? "")
    .filter(Boolean);
  return [...new Set(keys)];
}

/** Picks one configured bot for a new house match, or null when none exist. */
export function pickHouseBotKey(
  keys: readonly string[],
  random: () => number = Math.random,
): string | null {
  if (keys.length === 0) return null;
  const index = Math.min(
    keys.length - 1,
    Math.max(0, Math.floor(random() * keys.length)),
  );
  return keys[index] ?? null;
}

export const HOUSE_BOT_KEYS: readonly string[] = parseHouseBotKeys(
  env.NEXT_PUBLIC_HOUSE_BOT,
  env.NEXT_PUBLIC_HOUSE_BOTS,
);

/** True when at least one house bot address is configured. */
export const HAS_HOUSE_BOT = HOUSE_BOT_KEYS.length > 0;

/** Whether an address is one of the configured house bots. */
export function isHouseBotKey(key: string | null | undefined): boolean {
  return Boolean(key && HOUSE_BOT_KEYS.includes(key));
}
