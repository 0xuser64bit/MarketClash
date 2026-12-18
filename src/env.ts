import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";
import { SOLANA_CLUSTERS } from "./chain/cluster";

/**
 * The only module that reads `process.env` (enforced by ESLint).
 *
 * - `NEXT_PUBLIC_*` values are inlined into the browser bundle: they are public.
 * - Server-only secrets go in `server`; reading one in the browser throws.
 */
const client = {
  NEXT_PUBLIC_SOLANA_CLUSTER: z.enum(SOLANA_CLUSTERS).default("devnet"),
  NEXT_PUBLIC_SOLANA_RPC_URL: z.url({ protocol: /^https?$/ }).optional(),
};

export type RuntimeEnv = Record<keyof typeof client, string | undefined>;

export function createAppEnv(runtimeEnv: RuntimeEnv) {
  return createEnv({
    client,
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
});
