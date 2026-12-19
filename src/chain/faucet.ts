/**
 * Devnet SOL for new players. When checked on 2026-12-19, MagicBlock's devnet RPC granted
 * airdrops and api.devnet.solana.com had closed its faucet (ADR 0013). Mainnet has none.
 */

import {
  type Connection,
  LAMPORTS_PER_SOL,
  type PublicKey,
} from "@solana/web3.js";
import { env } from "@/env";
import { AppError } from "@/lib/errors";

export const AIRDROP_LAMPORTS = LAMPORTS_PER_SOL;

/** Whether an airdrop failure is the faucet's rate limit rather than an outage. */
export function isRateLimited(err: unknown): boolean {
  const text = err instanceof Error ? err.message : String(err);
  return /\b429\b|rate.?limit|too many requests|airdrop limit|faucet has (run dry|been closed)/i.test(
    text,
  );
}

export async function requestDevnetSol(
  connection: Connection,
  to: PublicKey,
  lamports = AIRDROP_LAMPORTS,
  cluster = env.NEXT_PUBLIC_SOLANA_CLUSTER,
): Promise<string> {
  if (cluster === "mainnet-beta") {
    throw new AppError(
      "INVALID_CONFIGURATION",
      "There is no faucet on mainnet.",
    );
  }
  try {
    const signature = await connection.requestAirdrop(to, lamports);
    const latest = await connection.getLatestBlockhash("confirmed");
    const result = await connection.confirmTransaction(
      { signature, ...latest },
      "confirmed",
    );
    if (result.value.err) throw new Error(JSON.stringify(result.value.err));
    return signature;
  } catch (cause) {
    throw new AppError(
      "TRANSACTION_FAILED",
      isRateLimited(cause)
        ? "The devnet faucet is rate-limiting requests. Try again in a minute, or use faucet.solana.com."
        : "The devnet faucet did not respond. Try again in a minute, or use faucet.solana.com.",
      { cause },
    );
  }
}
