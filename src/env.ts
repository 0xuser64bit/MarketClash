import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";
import { SOLANA_CLUSTERS } from "./chain/cluster";
import { LOG_LEVELS } from "./lib/log-levels";

/**
 * The only module that reads `process.env` (enforced by ESLint).
 *
 * next.config.ts imports this file, and the `@/` alias is not resolved there, so this
 * file and everything it imports must use relative imports (also enforced by ESLint).
 *
 * - `NEXT_PUBLIC_*` values are inlined into the browser bundle: they are public.
 * - Server-only secrets go in `server`; reading one in the browser throws.
 */
const client = {
  NEXT_PUBLIC_SOLANA_CLUSTER: z.enum(SOLANA_CLUSTERS).default("devnet"),
  NEXT_PUBLIC_SOLANA_RPC_URL: z.url({ protocol: /^https?$/ }).optional(),
  NEXT_PUBLIC_LOG_LEVEL: z.enum(LOG_LEVELS).optional(),
  /** House bot wallets that accept "play the house" invites; unset hides the option. */
  NEXT_PUBLIC_HOUSE_BOT: z
    .string()
    .regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/, "Must be a base58 public key")
    .optional(),
  /** Extra house bot wallets, comma-separated, to spread house matches over a pool. */
  NEXT_PUBLIC_HOUSE_BOTS: z
    .string()
    .refine(
      (value) => {
        const keys = value
          .split(",")
          .map((key) => key.trim())
          .filter(Boolean);
        return (
          keys.length > 0 &&
          keys.every((key) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(key))
        );
      },
      { message: "Must be comma-separated base58 public keys" },
    )
    .optional(),
};

const shared = {
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
};

export type RuntimeEnv = Record<
  keyof typeof client | keyof typeof shared,
  string | undefined
>;

export function createAppEnv(runtimeEnv: RuntimeEnv) {
  return createEnv({
    client,
    shared,
    experimental__runtimeEnv: runtimeEnv,
    emptyStringAsUndefined: true,
    createFinalSchema: (shape) =>
      z.object(shape).superRefine((value, ctx) => {
        if (
          value.NEXT_PUBLIC_SOLANA_CLUSTER === "mainnet-beta" &&
          !value.NEXT_PUBLIC_SOLANA_RPC_URL
        ) {
          ctx.addIssue({
            code: "custom",
            path: ["NEXT_PUBLIC_SOLANA_RPC_URL"],
            message:
              "Required when NEXT_PUBLIC_SOLANA_CLUSTER is mainnet-beta.",
          });
        }
      }),
  });
}

// Each variable is referenced literally so Next.js can inline it into client bundles.
export const env = createAppEnv({
  NEXT_PUBLIC_SOLANA_CLUSTER: process.env.NEXT_PUBLIC_SOLANA_CLUSTER,
  NEXT_PUBLIC_SOLANA_RPC_URL: process.env.NEXT_PUBLIC_SOLANA_RPC_URL,
  NEXT_PUBLIC_LOG_LEVEL: process.env.NEXT_PUBLIC_LOG_LEVEL,
  NEXT_PUBLIC_HOUSE_BOT: process.env.NEXT_PUBLIC_HOUSE_BOT,
  NEXT_PUBLIC_HOUSE_BOTS: process.env.NEXT_PUBLIC_HOUSE_BOTS,
  NODE_ENV: process.env.NODE_ENV,
});
