/**
 * Solana Explorer links. ER transactions and accounts are opened through the explorer's
 * custom-RPC mode pointed at the validator, so judges and players can audit every move.
 */

import type { PublicKey } from "@solana/web3.js";
import type { ErValidator } from "./validators";

const EXPLORER = "https://explorer.solana.com";

function suffix(validator: ErValidator | null): string {
  return validator
    ? `?cluster=custom&customUrl=${encodeURIComponent(validator.rpcUrl)}`
    : "?cluster=devnet";
}

/** A transaction on devnet, or on `validator`'s Ephemeral Rollup. */
export function txUrl(
  signature: string,
  validator: ErValidator | null = null,
): string {
  return `${EXPLORER}/tx/${signature}${suffix(validator)}`;
}

/** An account on devnet, or its live copy on `validator`'s Ephemeral Rollup. */
export function addressUrl(
  address: PublicKey | string,
  validator: ErValidator | null = null,
): string {
  const key = typeof address === "string" ? address : address.toBase58();
  return `${EXPLORER}/address/${key}${suffix(validator)}`;
}
