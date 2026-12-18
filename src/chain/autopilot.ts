/**
 * What a client should send next for a match, given its current state. Pure, so the UI
 * and the house bot share one copy of the timing rules (mirrored from `Match::progress`
 * in the program, which stays authoritative: a premature action simply fails).
 */

import { RULES } from "@/lib/rules";
import { MOVE_PENDING, type MatchView } from "./client";

export type AutoAction =
  | { readonly kind: "requestSeed" }
  | { readonly kind: "reveal"; readonly round: number }
  | { readonly kind: "advance"; readonly reason: string }
  | { readonly kind: "finish" };

export interface AutopilotInput {
  readonly match: MatchView;
  /** Seat of the local player, or null for a spectator (who may still crank). */
  readonly seat: 0 | 1 | null;
  /** Chain time in unix seconds. */
  readonly now: number;
  /** Whether the local player holds the salt and move for the current round. */
  readonly canReveal: boolean;
}

export function nextAutoAction({
  match,
  seat,
  now,
  canReveal,
}: AutopilotInput): AutoAction | null {
  switch (match.status) {
    case "open":
      return null;
    case "ready":
      return seat === null ? null : { kind: "requestSeed" };
    case "awaitingSeed":
      if (now > match.delegatedAt + RULES.seedVoidSecs) {
        return { kind: "advance", reason: "no randomness: void" };
      }
      if (seat !== null && now >= match.vrfRequestedAt + RULES.seedRetrySecs) {
        return { kind: "requestSeed" };
      }
      return null;
    case "finished":
    case "voided":
      return { kind: "finish" };
    case "active":
      break;
  }

  const round = match.round;
  const mine = seat === null ? undefined : match.moves[seat]?.[round];
  const myRevealPending =
    seat !== null &&
    mine?.state === MOVE_PENDING &&
    match.committed[seat] &&
    canReveal;

  switch (match.phase) {
    case "commit":
      return now > match.phaseDeadline
        ? { kind: "advance", reason: "commit deadline passed" }
        : null;
    case "window":
      if (now < match.windowEnd) return null;
      return myRevealPending
        ? { kind: "reveal", round }
        : { kind: "advance", reason: "close the price window" };
    case "reveal":
      if (myRevealPending && now <= match.phaseDeadline)
        return { kind: "reveal", round };
      return now > match.phaseDeadline
        ? { kind: "advance", reason: "reveal deadline passed" }
        : null;
    case "done":
      return null;
  }
}

/** Seconds until the current phase's next deadline, for timers (never negative). */
export function secondsLeft(match: MatchView, now: number): number {
  const target =
    match.status === "active" && match.phase === "window"
      ? match.windowEnd
      : match.phaseDeadline;
  return Math.max(0, target - now);
}
