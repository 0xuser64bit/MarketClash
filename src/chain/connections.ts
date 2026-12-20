/**
 * Shared connections: one to Solana (from `@/env`) and one per ER validator, plus the
 * helpers that make ER play feel instant: nearest-validator selection, a fresh blockhash
 * cache and chain time.
 */

import {
  type BlockhashWithExpiryBlockHeight,
  Connection,
  SYSVAR_CLOCK_PUBKEY,
} from "@solana/web3.js";
import { env } from "@/env";
import { AppError } from "@/lib/errors";
import {
  DEVNET_GENESIS_HASH,
  type SolanaCluster,
  resolveClusterConfig,
} from "./cluster";
import {
  DEFAULT_VALIDATOR,
  ER_VALIDATORS,
  type ErValidator,
} from "./validators";

export function baseRpcUrl(): string {
  return resolveClusterConfig({
    cluster: env.NEXT_PUBLIC_SOLANA_CLUSTER,
    rpcUrl: env.NEXT_PUBLIC_SOLANA_RPC_URL,
  }).rpcUrl;
}

let base: Connection | undefined;

export function baseConnection(): Connection {
  base ??= new Connection(baseRpcUrl(), "confirmed");
  return base;
}

const ers = new Map<string, Connection>();

export function erConnection(validator: ErValidator): Connection {
  let connection = ers.get(validator.id);
  if (!connection) {
    connection = new Connection(validator.rpcUrl, {
      commitment: "confirmed",
      wsEndpoint: validator.wsUrl,
    });
    ers.set(validator.id, connection);
  }
  return connection;
}

/** Round-trip time to a validator in ms (the second of two calls, so TLS is warm). */
export async function measureLatency(validator: ErValidator): Promise<number> {
  const connection = erConnection(validator);
  await connection.getSlot();
  const started = performance.now();
  await connection.getSlot();
  return performance.now() - started;
}

/** Upper bound on one validator's probe, so one unreachable endpoint cannot stall the picker. */
export const VALIDATOR_TIMEOUT_MS = 4_000;

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("Validator timed out")), ms);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

/** The allowed validator with the lowest latency from here; the default on failure. */
export async function nearestValidator(
  candidates: readonly ErValidator[] = ER_VALIDATORS,
): Promise<{ validator: ErValidator; latencies: Record<string, number> }> {
  if (candidates.length === 0) {
    return { validator: DEFAULT_VALIDATOR, latencies: {} };
  }
  const results = await Promise.all(
    candidates.map(async (v) => {
      try {
        return {
          v,
          ms: await withTimeout(measureLatency(v), VALIDATOR_TIMEOUT_MS),
        };
      } catch {
        return { v, ms: Number.POSITIVE_INFINITY };
      }
    }),
  );
  const latencies = Object.fromEntries(
    results.map((r) => [r.v.id, Math.round(r.ms)]),
  );
  const best = results.reduce((a, b) => (b.ms < a.ms ? b : a));
  return {
    validator: Number.isFinite(best.ms) ? best.v : DEFAULT_VALIDATOR,
    latencies,
  };
}

/**
 * Keeps a recent blockhash so a move costs one round-trip instead of two. An ER
 * produces a block every few tens of milliseconds, so the cache is short-lived.
 */
export class BlockhashCache {
  private cached:
    { value: BlockhashWithExpiryBlockHeight; at: number } | undefined;
  private pending: Promise<BlockhashWithExpiryBlockHeight> | undefined;

  constructor(
    private readonly connection: Connection,
    private readonly maxAgeMs = 2_000,
    private readonly now: () => number = Date.now,
  ) {}

  async get(): Promise<BlockhashWithExpiryBlockHeight> {
    if (this.cached && this.now() - this.cached.at < this.maxAgeMs)
      return this.cached.value;
    return this.refresh();
  }

  refresh(): Promise<BlockhashWithExpiryBlockHeight> {
    this.pending ??= this.connection
      .getLatestBlockhash("confirmed")
      .then((value) => {
        this.cached = { value, at: this.now() };
        return value;
      })
      .finally(() => {
        this.pending = undefined;
      });
    return this.pending;
  }
}

/** Unix time on a cluster, from its Clock sysvar (the time the program will see). */
export async function chainTime(connection: Connection): Promise<number> {
  const info = await connection.getAccountInfo(
    SYSVAR_CLOCK_PUBKEY,
    "processed",
  );
  if (!info || info.data.length < 40)
    throw new Error("Clock sysvar unavailable");
  return Number(
    new DataView(info.data.buffer, info.data.byteOffset).getBigInt64(32, true),
  );
}

/**
 * Chain time minus local time, in seconds, from one Clock sysvar read. The read is
 * assumed to land halfway through the round trip.
 */
export async function clockOffset(
  connection: Connection,
  now: () => number = () => Date.now(),
): Promise<number> {
  const started = now();
  const chain = await chainTime(connection);
  return chain - (started + now()) / 2 / 1000;
}

/**
 * Resolves when `connection` serves devnet (or the configured cluster is localnet) and
 * rejects otherwise. A cluster label can be wrong; the genesis hash cannot.
 */
export async function assertTestCluster(
  connection: Connection,
  cluster: SolanaCluster = env.NEXT_PUBLIC_SOLANA_CLUSTER,
): Promise<void> {
  if (cluster === "localnet") return;
  const genesis = await connection.getGenesisHash();
  if (cluster !== "devnet" || genesis !== DEVNET_GENESIS_HASH) {
    throw new AppError(
      "INVALID_CONFIGURATION",
      "This only works on Solana devnet.",
    );
  }
}
