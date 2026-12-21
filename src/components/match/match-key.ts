import { PublicKey } from "@solana/web3.js";

/** A base58 match address from the route, or null when it cannot be read. */
export function parseMatchKey(value: string): PublicKey | null {
  try {
    return new PublicKey(value);
  } catch {
    return null;
  }
}
