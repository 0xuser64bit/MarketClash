/**
 * House bot configuration (ADR 0012), validated with zod. The entry script passes in
 * `process.env`; nothing in src/bot reads the environment itself.
 */

import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { z } from "zod";
import { resolveClusterConfig } from "@/chain/cluster";
import { LOG_LEVELS } from "@/lib/log-levels";

const expandHome = (path: string) =>
  path === "~" || path.startsWith("~/") ? join(homedir(), path.slice(2)) : path;

// zod returns a default as is, so the default goes before the transform.
const path = (fallback: string) =>
  z
    .string()
    .min(1)
    .default(fallback)
    .transform((p) => resolve(expandHome(p)));
const flag = z
  .enum(["0", "1", "true", "false"])
  .default("0")
  .transform((v) => v === "1" || v === "true");

const schema = z.object({
  HOUSE_BOT_KEYPAIR: path("~/.config/market-clash/house-bot.json"),
  HOUSE_BOT_KEYPAIRS: z.string().optional(),
  HOUSE_BOT_CREATE: flag,
  HOUSE_BOT_DATA: path("~/.config/market-clash/house-bot-data"),
  HOUSE_BOT_RPC_URL: z
    .url({ protocol: /^https?$/ })
    .default(resolveClusterConfig({ cluster: "devnet" }).rpcUrl),
  HOUSE_BOT_OPEN_AFTER: z.coerce.number().int().min(0).max(3_600).default(10),
  HOUSE_BOT_MIN_BALANCE: z.coerce.number().min(0).max(100).default(0.5),
  NEXT_PUBLIC_LOG_LEVEL: z.enum(LOG_LEVELS).default("info"),
});

export interface BotWorker {
  /** Keypair file for this bot's wallet. */
  readonly keypairPath: string;
  /** Session keys and move salts for this bot, isolated per worker. */
  readonly dataDir: string;
}

export interface BotConfig {
  /** Keypair file; created (mode 600) only when `createKeypair` is set. */
  readonly keypairPath: string;
  readonly createKeypair: boolean;
  /** Directory for session keys and move salts. */
  readonly dataDir: string;
  /** Every configured bot wallet: one entry for a single bot, N for a pool. */
  readonly workers: readonly BotWorker[];
  readonly rpcUrl: string;
  /** Seconds before the bot also takes an untaken free open match; 0 never. */
  readonly openAfterSecs: number;
  /** SOL below which the bot asks the devnet faucet for more. */
  readonly minBalanceSol: number;
  readonly logLevel: (typeof LOG_LEVELS)[number];
}

export function parseBotConfig(
  source: Record<string, string | undefined>,
): BotConfig {
  const values = Object.fromEntries(
    Object.entries(source).filter(([, v]) => v !== undefined && v !== ""),
  );
  const parsed = schema.safeParse(values);
  if (!parsed.success) {
    const problems = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid house bot configuration: ${problems}`);
  }
  const c = parsed.data;
  const keypairPaths =
    c.HOUSE_BOT_KEYPAIRS === undefined
      ? [c.HOUSE_BOT_KEYPAIR]
      : c.HOUSE_BOT_KEYPAIRS.split(",")
          .map((p) => p.trim())
          .filter(Boolean)
          .map((p) => resolve(expandHome(p)));
  const first = keypairPaths[0];
  if (!first) {
    throw new Error(
      "Invalid house bot configuration: HOUSE_BOT_KEYPAIRS: needs at least one keypair path",
    );
  }
  const workers: BotWorker[] = keypairPaths.map((keypairPath, i) => ({
    keypairPath,
    dataDir:
      keypairPaths.length === 1
        ? c.HOUSE_BOT_DATA
        : join(c.HOUSE_BOT_DATA, `bot-${i + 1}`),
  }));
  return {
    keypairPath: first,
    createKeypair: c.HOUSE_BOT_CREATE,
    dataDir: c.HOUSE_BOT_DATA,
    workers,
    rpcUrl: c.HOUSE_BOT_RPC_URL,
    openAfterSecs: c.HOUSE_BOT_OPEN_AFTER,
    minBalanceSol: c.HOUSE_BOT_MIN_BALANCE,
    logLevel: c.NEXT_PUBLIC_LOG_LEVEL,
  };
}
