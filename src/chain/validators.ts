/**
 * MagicBlock devnet Ephemeral Rollup validators a match may be delegated to. Identities
 * were read from each endpoint's `getIdentity` on 2026-12-18 and must also be in the
 * program's `Config.allowed_validators`. The TEE validator is left out: it needs an
 * authorization token for reads.
 */

import { PublicKey } from "@solana/web3.js";

export interface ErValidator {
  readonly id: "us" | "eu" | "asia";
  readonly label: string;
  readonly identity: PublicKey;
  readonly rpcUrl: string;
  readonly wsUrl: string;
}

export const ER_VALIDATORS: readonly ErValidator[] = [
  {
    id: "us",
    label: "US",
    identity: new PublicKey("MUS3hc9TCw4cGC12vHNoYcCGzJG1txjgQLZWVoeNHNd"),
    rpcUrl: "https://devnet-us.magicblock.app",
    wsUrl: "wss://devnet-us.magicblock.app",
  },
  {
    id: "eu",
    label: "Europe",
    identity: new PublicKey("MEUGGrYPxKk17hCr7wpT6s8dtNokZj5U2L57vjYMS8e"),
    rpcUrl: "https://devnet-eu.magicblock.app",
    wsUrl: "wss://devnet-eu.magicblock.app",
  },
  {
    id: "asia",
    label: "Asia",
    identity: new PublicKey("MAS1Dt9qreoRMQ14YQuhg8UTZMMzDdKhmkZMECCzk57"),
    rpcUrl: "https://devnet-as.magicblock.app",
    wsUrl: "wss://devnet-as.magicblock.app",
  },
];

export const DEFAULT_VALIDATOR = ER_VALIDATORS[0] as ErValidator;

export function validatorByIdentity(
  identity: PublicKey | string,
): ErValidator | undefined {
  const key = typeof identity === "string" ? identity : identity.toBase58();
  return ER_VALIDATORS.find((v) => v.identity.toBase58() === key);
}
