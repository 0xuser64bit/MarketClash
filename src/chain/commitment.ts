/**
 * Move commitments: `sha256(match ‖ round ‖ seat ‖ card ‖ direction ‖ salt)`, byte for
 * byte what `state::commitment_hash` verifies onchain. Uses WebCrypto (browser and Node).
 */

import type { PublicKey } from "@solana/web3.js";

export function randomSalt(): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(32));
}

export async function commitmentHash(
  match: PublicKey,
  round: number,
  seat: number,
  card: number,
  direction: number,
  salt: Uint8Array,
): Promise<Uint8Array> {
  if (salt.length !== 32) throw new RangeError("The salt must be 32 bytes.");
  const preimage = new Uint8Array(32 + 4 + 32);
  preimage.set(match.toBytes(), 0);
  preimage.set([round, seat, card, direction], 32);
  preimage.set(salt, 36);
  return new Uint8Array(await crypto.subtle.digest("SHA-256", preimage));
}
