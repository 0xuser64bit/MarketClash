/**
 * Creating, joining and cancelling matches: the base-layer transactions of the lobby.
 * Shared by the web lobby and the house bot. The program checks every rule (ownership,
 * invitations, stakes); `canJoin` only decides what to offer.
 */

import { type Connection, PublicKey } from "@solana/web3.js";
import { AppError } from "@/lib/errors";
import { RULES } from "@/lib/rules";
import {
  type LoadoutCard,
  type MatchView,
  cancelMatchIx,
  createMatchIx,
  delegateMatchIx,
  joinMatchIx,
} from "./client";
import { type MarketClashProgram, matchPda } from "./program";
import { type KeyValueStore, createSession } from "./session";
import {
  type SendOptions,
  type TransactionSigner,
  sendInstructions,
} from "./tx";

export interface NewMatch {
  readonly windowSecs: number;
  readonly stakeLamports: bigint;
  /** The only wallet allowed to join, or null for an open match. */
  readonly invited: PublicKey | null;
  /** Identity of the ER validator the match is delegated to. */
  readonly validator: PublicKey;
  readonly loadout: readonly LoadoutCard[];
}

const loadoutOf = (cards: readonly LoadoutCard[]) =>
  cards.map((c) => ({ mint: c.mint, tokenAccount: c.tokenAccount }));

function requireLoadout(cards: readonly LoadoutCard[]): void {
  if (cards.length !== RULES.loadoutSize) {
    throw new AppError(
      "TRANSACTION_FAILED",
      `Pick ${RULES.loadoutSize} cards for your loadout.`,
    );
  }
}

/**
 * A fresh match nonce: milliseconds since the epoch with 10 random bits appended, so
 * two tabs (or a double click) in the same millisecond still get different matches.
 */
export function newMatchNonce(
  now = Date.now(),
  random: () => number = () =>
    crypto.getRandomValues(new Uint16Array(1))[0] ?? 0,
): bigint {
  return BigInt(now) * 1024n + BigInt(random() & 1023);
}

/** Creates a match; its session key is stored before the transaction is sent. */
export async function createMatch(
  program: MarketClashProgram,
  connection: Connection,
  signer: TransactionSigner,
  store: KeyValueStore,
  params: NewMatch,
  nonce = newMatchNonce(),
): Promise<{ address: PublicKey; signature: string }> {
  requireLoadout(params.loadout);
  const address = matchPda(signer.publicKey, nonce);
  const session = createSession(store, address);
  const signature = await sendInstructions(connection, signer, [
    await createMatchIx(program, {
      creator: signer.publicKey,
      nonce,
      windowSecs: params.windowSecs,
      stakeLamports: params.stakeLamports,
      invited: params.invited ?? PublicKey.default,
      validator: params.validator,
      sessionKey: session.publicKey,
      loadout: loadoutOf(params.loadout),
    }),
  ]);
  return { address, signature };
}

/**
 * Joins an open match and delegates it to its Ephemeral Rollup in the same transaction.
 * The session key is stored before sending, so a reload mid-send can still play.
 */
export async function joinMatch(
  program: MarketClashProgram,
  connection: Connection,
  signer: TransactionSigner,
  store: KeyValueStore,
  match: MatchView,
  loadout: readonly LoadoutCard[],
  options: SendOptions = {},
): Promise<string> {
  requireLoadout(loadout);
  const session = createSession(store, match.address);
  return sendInstructions(
    connection,
    signer,
    [
      await joinMatchIx(program, {
        opponent: signer.publicKey,
        matchAccount: match.address,
        matchId: match.matchId,
        sessionKey: session.publicKey,
        loadout: loadoutOf(loadout),
      }),
      await delegateMatchIx(
        program,
        signer.publicKey,
        match.creator,
        match.nonce,
      ),
    ],
    options,
  );
}

/** Cancels the creator's own open match and refunds the stake. */
export async function cancelMatch(
  program: MarketClashProgram,
  connection: Connection,
  signer: TransactionSigner,
  match: MatchView,
): Promise<string> {
  return sendInstructions(connection, signer, [
    await cancelMatchIx(program, signer.publicKey, match.address),
  ]);
}

/** Whether `viewer` may join `match`: open, not their own, and open to them. */
export function canJoin(match: MatchView, viewer: PublicKey | null): boolean {
  if (!viewer || match.status !== "open" || match.creator.equals(viewer))
    return false;
  return (
    match.invited.equals(PublicKey.default) || match.invited.equals(viewer)
  );
}
