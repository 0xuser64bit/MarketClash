/**
 * What a client should send next for a match, given its current state. Pure, so the UI
 * and the house bot share one copy of the timing rules (mirrored from `Match::progress`
 * in the program, which stays authoritative: a premature action simply fails).
 */

import type { PublicKey, TransactionInstruction } from "@solana/web3.js";
import { RULES } from "@/lib/rules";
import {
  MOVE_PENDING,
  type MatchView,
  advanceIx,
  finishMatchIx,
  requestSeedIx,
  revealMoveIx,
} from "./client";
import { commitmentHash } from "./commitment";
import type { MarketClashProgram } from "./program";
import type { StoredMove } from "./session";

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

export interface AutoPlan {
  readonly action: AutoAction;
  readonly move: StoredMove | null;
}

/**
 * Resolves the matching stored move before deciding what to do, so a browser holding a
 * stale candidate does not loop on a reveal that cannot match the commitment. With no
 * matching move it falls through to the permissionless advance.
 */
export async function planAutoAction({
  match,
  seat,
  now,
  candidates,
}: {
  match: MatchView;
  seat: 0 | 1 | null;
  now: number;
  candidates: readonly StoredMove[];
}): Promise<AutoPlan | null> {
  let move: StoredMove | null = null;
  if (
    seat !== null &&
    match.status === "active" &&
    (match.phase === "window" || match.phase === "reveal")
  ) {
    const mine = match.moves[seat]?.[match.round];
    if (
      mine?.state === MOVE_PENDING &&
      match.committed[seat] &&
      candidates.length > 0
    ) {
      move = await revealableMove(match, seat, candidates);
    }
  }
  const action = nextAutoAction({
    match,
    seat,
    now,
    canReveal: move !== null,
  });
  if (!action) return null;
  if (action.kind === "reveal") return move ? { action, move } : null;
  return { action, move: null };
}

/** Seconds until the current phase's next deadline, for timers (never negative). */
export function secondsLeft(match: MatchView, now: number): number {
  const target =
    match.status === "active" && match.phase === "window"
      ? match.windowEnd
      : match.phaseDeadline;
  return Math.max(0, target - now);
}

/** Minimum gap between attempts of the same automatic action, in milliseconds. */
export const AUTO_RETRY_MS: Readonly<Record<AutoAction["kind"], number>> = {
  requestSeed: 3_000,
  reveal: 1_200,
  advance: 2_000,
  finish: 4_000,
};

/**
 * The instruction for an automatic action, signed by `actor` (a session key, or any
 * keypair for the permissionless cranks). Null when a reveal has no stored move.
 */
export function autoActionIx(
  program: MarketClashProgram,
  actor: PublicKey,
  match: PublicKey,
  action: AutoAction,
  move: StoredMove | null,
): Promise<TransactionInstruction> | null {
  switch (action.kind) {
    case "requestSeed":
      return requestSeedIx(program, actor, match);
    case "reveal":
      return move
        ? revealMoveIx(program, actor, match, { round: action.round, ...move })
        : null;
    case "advance":
      return advanceIx(program, actor, match);
    case "finish":
      return finishMatchIx(program, actor, match);
  }
}

/**
 * Remembers when each keyed attempt was last made, so clients that race to crank the
 * same match retry at a bounded rate instead of on every tick.
 */
export class AttemptGate {
  private readonly last = new Map<string, number>();

  /** True (and records the attempt) when `key` was not tried in the last `gapMs`. */
  tryNow(key: string, gapMs: number, now = Date.now()): boolean {
    const previous = this.last.get(key);
    if (previous !== undefined && now - previous < gapMs) return false;
    this.last.set(key, now);
    if (this.last.size > 512) this.prune(now);
    return true;
  }

  private prune(now: number): void {
    for (const [key, at] of this.last) {
      if (now - at > 60_000) this.last.delete(key);
    }
  }
}

const sameBytes = (a: Uint8Array, b: Uint8Array) =>
  a.length === b.length && a.every((byte, i) => byte === b[i]);

/**
 * The stored move whose hash is the seat's commitment onchain for the current round,
 * or null. A client may hold several candidates (a retried commit), and only the one
 * that landed can be revealed.
 */
export async function revealableMove(
  match: MatchView,
  seat: 0 | 1,
  candidates: readonly StoredMove[],
): Promise<StoredMove | null> {
  const onchain = match.commitments[seat];
  for (const move of [...candidates].reverse()) {
    const hash = await commitmentHash(
      match.address,
      match.round,
      seat,
      move.card,
      move.direction,
      move.salt,
    );
    if (sameBytes(hash, onchain)) return move;
  }
  return null;
}
