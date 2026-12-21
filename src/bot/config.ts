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
  HOUSE_BOT_CREATE: flag,
  HOUSE_BOT_DATA: path("~/.config/market-clash/house-bot-data"),
  HOUSE_BOT_RPC_URL: z
    .url({ protocol: /^https?$/ })
    .default(resolveClusterConfig({ cluster: "devnet" }).rpcUrl),
  HOUSE_BOT_OPEN_AFTER: z.coerce.number().int().min(0).max(3_600).default(10),
  HOUSE_BOT_MIN_BALANCE: z.coerce.number().min(0).max(100).default(0.5),
  NEXT_PUBLIC_LOG_LEVEL: z.enum(LOG_LEVELS).default("info"),
});

export interface BotConfig {
  /** Keypair file; created (mode 600) only when `createKeypair` is set. */
  readonly keypairPath: string;
  readonly createKeypair: boolean;
  /** Directory for session keys and move salts. */
  readonly dataDir: string;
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
  return {
    keypairPath: c.HOUSE_BOT_KEYPAIR,
    createKeypair: c.HOUSE_BOT_CREATE,
    dataDir: c.HOUSE_BOT_DATA,
    rpcUrl: c.HOUSE_BOT_RPC_URL,
    openAfterSecs: c.HOUSE_BOT_OPEN_AFTER,
    minBalanceSol: c.HOUSE_BOT_MIN_BALANCE,
    logLevel: c.NEXT_PUBLIC_LOG_LEVEL,
  };
}
