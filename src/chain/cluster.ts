/**
 * Solana cluster selection. Pure configuration: no SDK imports, no network access.
 * Connections are built from it by the chain client (ADR 0007).
 */

import { AppError } from "../lib/errors";

export const SOLANA_CLUSTERS = ["localnet", "devnet", "mainnet-beta"] as const;

export type SolanaCluster = (typeof SOLANA_CLUSTERS)[number];

/**
 * Public endpoints used when no RPC URL is configured. Mainnet has none on purpose.
 * Devnet uses MagicBlock's router: it serves the same devnet state as
 * api.devnet.solana.com, answers faster from most regions and still grants airdrops,
 * which the guest wallet relies on.
 */
const DEFAULT_RPC_URLS = {
  localnet: "http://127.0.0.1:8899",
  devnet: "https://rpc.magicblock.app/devnet",
} as const satisfies Partial<Record<SolanaCluster, string>>;

/** Devnet's genesis hash, to check that an RPC endpoint really serves devnet. */
export const DEVNET_GENESIS_HASH =
  "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG";

export interface ClusterConfig {
  readonly cluster: SolanaCluster;
  readonly rpcUrl: string;
}

export function resolveClusterConfig(input: {
  cluster: SolanaCluster;
  rpcUrl?: string | undefined;
}): ClusterConfig {
  if (input.rpcUrl) {
    return { cluster: input.cluster, rpcUrl: input.rpcUrl };
  }
  if (input.cluster === "mainnet-beta") {
    throw new AppError(
      "INVALID_CONFIGURATION",
      "An explicit RPC URL is required for mainnet-beta; the public endpoint is rate-limited and unsuitable for production.",
    );
  }
  return { cluster: input.cluster, rpcUrl: DEFAULT_RPC_URLS[input.cluster] };
}
