import { PublicKey } from "@solana/web3.js";
import type { MatchView } from "@/chain/client";
import { shortKey } from "@/lib/format";

export type SummaryTone = "live" | "gain" | "loss" | "attention" | "muted";

export interface MatchSummary {
  /** One or two words: Live, Waiting, Won, Lost, To settle… */
  readonly status: string;
  readonly tone: SummaryTone;
  /** Who sits across from `me`: a short key, "House bot" or "Open seat". */
  readonly opponent: string;
  /** `me`'s total PnL once the match is finished, else null. */
  readonly totalCents: number | null;
}

/**
 * How one of the player's matches reads in a list. `live` means the match is delegated
 * and its state came from the rollup.
 */
export function matchSummary(
  match: MatchView,
  me: PublicKey | null,
  live: boolean,
  houseBots?: readonly string[],
): MatchSummary {
  const seat = me ? match.players.findIndex((p) => p.equals(me)) : -1;
  // Without a seat (a spectator), the second seat reads as the opponent.
  const other = match.players[seat === 1 ? 0 : 1];
  const opponent =
    !other || other.equals(PublicKey.default)
      ? "Open seat"
      : houseBots?.includes(other.toBase58())
        ? "House bot"
        : shortKey(other.toBase58());
  const totalCents =
    match.status === "finished" && seat >= 0
      ? (match.totals[seat as 0 | 1] ?? 0)
      : null;
  const base = { opponent, totalCents };

  if (live) return { ...base, status: "Live", tone: "live" };
  switch (match.status) {
    case "open":
      return { ...base, status: "Waiting", tone: "muted" };
    case "ready":
    case "awaitingSeed":
      return { ...base, status: "Starting", tone: "muted" };
    case "active":
      return { ...base, status: "In play", tone: "live" };
    case "finished":
    case "voided":
      break;
  }
  if (!match.settled)
    return { ...base, status: "To settle", tone: "attention" };
  if (match.status === "voided")
    return { ...base, status: "Voided", tone: "muted" };
  if (match.winner === 2) return { ...base, status: "Draw", tone: "muted" };
  if (seat < 0) return { ...base, status: "Finished", tone: "muted" };
  return match.winner === seat
    ? { ...base, status: "Won", tone: "gain" }
    : { ...base, status: "Lost", tone: "loss" };
}
