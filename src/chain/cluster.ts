/**
 * Solana cluster selection. Pure configuration: no SDK imports, no network access.
 * Which client library talks to the cluster is an open decision (ADR 0007).
 */

import { AppError } from "../lib/errors";

export const SOLANA_CLUSTERS = ["localnet", "devnet", "mainnet-beta"] as const;

export type SolanaCluster = (typeof SOLANA_CLUSTERS)[number];

/** Public endpoints used when no RPC URL is configured. Mainnet has none on purpose. */
const DEFAULT_RPC_URLS = {
  localnet: "http://127.0.0.1:8899",
  devnet: "https://api.devnet.solana.com",
} as const satisfies Partial<Record<SolanaCluster, string>>;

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
