/**
 * Getting a wallet ready to play: a profile and the three starter cards, in a single
 * transaction (about 920 bytes, under the 1232-byte limit). Shared by the lobby and the
 * house bot.
 */

import { type Connection, Keypair } from "@solana/web3.js";
import { AppError } from "@/lib/errors";
import {
  type ProfileView,
  claimStarterCardIx,
  createProfileIx,
} from "./client";
import type { MarketClashProgram } from "./program";
import { type TransactionSigner, sendInstructions } from "./tx";

/** Starter slots still unclaimed, from the profile's bitmask (all three without a profile). */
export function missingStarters(profile: ProfileView | null): number[] {
  const claimed = profile?.starterClaimed ?? 0;
  return [0, 1, 2].filter((slot) => (claimed & (1 << slot)) === 0);
}

/** Creates the profile (if needed) and claims every missing starter card. */
export async function onboard(
  program: MarketClashProgram,
  signer: TransactionSigner,
  connection: Connection,
  profile: ProfileView | null,
): Promise<string> {
  const owner = signer.publicKey;
  const slots = missingStarters(profile);
  if (slots.length === 0) {
    throw new AppError(
      "TRANSACTION_FAILED",
      "Your starter cards are already claimed.",
    );
  }
  const mints = slots.map(() => Keypair.generate());
  const instructions = [
    ...(profile ? [] : [await createProfileIx(program, owner)]),
    ...(await Promise.all(
      slots.map((slot, i) =>
        claimStarterCardIx(
          program,
          owner,
          slot,
          (mints[i] as Keypair).publicKey,
        ),
      ),
    )),
  ];
  return sendInstructions(connection, signer, instructions, { signers: mints });
}
