"use client";

import { Keypair, type TransactionInstruction } from "@solana/web3.js";
import { useEffect, useRef } from "react";
import {
  AUTO_RETRY_MS,
  type AutoAction,
  AttemptGate,
  autoActionIx,
  nextAutoAction,
  revealableMove,
} from "@/chain/autopilot";
import type { MatchView } from "@/chain/client";
import type { MarketClashProgram } from "@/chain/program";
import { loadMoves } from "@/chain/session";
import { serializeError } from "@/lib/errors";
import { logger } from "@/lib/logger";

const log = logger.child({ scope: "autopilot" });

export const AUTO_LABEL: Record<AutoAction["kind"], string> = {
  requestSeed: "Request VRF seed",
  reveal: "Reveal move",
  advance: "Advance phase",
  finish: "Finish: commit and undelegate",
};

export interface AutopilotState {
  readonly match: MatchView | null;
  readonly seat: 0 | 1 | null;
  /** The seat's session key, when this browser holds the one registered onchain. */
  readonly session: Keypair | null;
  /** Chain time in unix seconds, or null before the first clock sync. */
  readonly now: number | null;
  /** Whether the match is live on its Ephemeral Rollup. */
  readonly onEr: boolean;
}

export type AutopilotSend = (
  label: string,
  actor: Keypair,
  ix: TransactionInstruction,
) => Promise<unknown>;

/**
 * Sends the next automatic action for a live match: the player's reveal at the window
 * close, and the permissionless cranks (seed request, deadlines, return to Solana).
 * A spectator cranks with a throwaway keypair. The program decides whether an action
 * is due; an early or duplicate one simply fails.
 */
export function useAutopilot(
  state: AutopilotState,
  program: MarketClashProgram,
  send: AutopilotSend,
): void {
  const latest = useRef(state);
  useEffect(() => {
    latest.current = state;
  });

  useEffect(() => {
    const gate = new AttemptGate();
    let crank: Keypair | null = null;
    let inflight = false;
    const timer = setInterval(() => {
      const { match, seat, session, now, onEr } = latest.current;
      if (!match || !onEr || now === null || inflight) return;
      const player = session ? seat : null;
      const candidates =
        player === null
          ? []
          : loadMoves(window.localStorage, match.address, match.round);
      const action = nextAutoAction({
        match,
        seat: player,
        now,
        canReveal: candidates.length > 0,
      });
      if (!action) return;
      const key = `${action.kind}:${match.round}:${match.phase}`;
      if (!gate.tryNow(key, AUTO_RETRY_MS[action.kind])) return;

      crank ??= Keypair.generate();
      const actor = session ?? crank;
      inflight = true;
      void (async () => {
        const move =
          action.kind === "reveal" && player !== null
            ? await revealableMove(match, player, candidates)
            : null;
        if (action.kind === "reveal" && !move) {
          log.warn("No stored move matches this round's commitment", {
            round: match.round,
          });
          return;
        }
        const ix = await autoActionIx(
          program,
          actor.publicKey,
          match.address,
          action,
          move,
        );
        if (ix) await send(AUTO_LABEL[action.kind], actor, ix);
      })()
        .catch((err: unknown) =>
          // Both players' clients race to crank, so a lost race is expected.
          log.debug("Automatic action failed", {
            kind: action.kind,
            err: serializeError(err),
          }),
        )
        .finally(() => {
          inflight = false;
        });
    }, 300);
    return () => clearInterval(timer);
  }, [program, send]);
}
