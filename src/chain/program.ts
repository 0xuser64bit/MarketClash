/**
 * The market_clash program: typed Anchor client, program-derived addresses and the
 * MagicBlock addresses it talks to. Framework-free; every SDK type stays in src/chain.
 */

import { AnchorProvider, Program } from "@anchor-lang/core";
import {
  type Connection,
  PublicKey,
  type Transaction,
  type VersionedTransaction,
} from "@solana/web3.js";
import idlJson from "./idl/market_clash.json";
import type { MarketClash } from "./idl/market_clash";

const idl = idlJson as MarketClash;

export const PROGRAM_ID = new PublicKey(idl.address);
export const TOKEN_2022_PROGRAM_ID = new PublicKey(
  "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb",
);
export const ASSOCIATED_TOKEN_PROGRAM_ID = new PublicKey(
  "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL",
);
/** MagicBlock VRF program and the queue that serves requests made on an ER. */
export const VRF_PROGRAM_ID = new PublicKey(
  "Vrf1RNUjXmQGjmQrQLvJHs9SNkvDJEsRVFPkfSQUwGz",
);
export const EPHEMERAL_VRF_QUEUE = new PublicKey(
  "5hBR571xnXppuCPveTrctfTU7tJLSN94nq7kv7FRK5Tc",
);
/** MagicBlock pricing oracle that keeps Pyth Lazer feeds fresh on every ER. */
export const ORACLE_PROGRAM_ID = new PublicKey(
  "PriCems5tHihc6UDXDjzjeawomAwBduWMGAi8ZUjppd",
);

/** The program only builds instructions here; signing happens in the caller's wallet. */
const readOnlyWallet = {
  publicKey: PublicKey.default,
  signTransaction<T extends Transaction | VersionedTransaction>(): Promise<T> {
    return Promise.reject(
      new Error("The read-only program client cannot sign."),
    );
  },
  signAllTransactions<T extends Transaction | VersionedTransaction>(): Promise<
    T[]
  > {
    return Promise.reject(
      new Error("The read-only program client cannot sign."),
    );
  },
};

export type MarketClashProgram = Program<MarketClash>;

export function programFor(connection: Connection): MarketClashProgram {
  const provider = new AnchorProvider(connection, readOnlyWallet, {
    commitment: "confirmed",
  });
  return new Program<MarketClash>(idl, provider);
}

const encoder = new TextEncoder();
const seed = (text: string) => encoder.encode(text);

function pda(seeds: Uint8Array[], programId = PROGRAM_ID): PublicKey {
  return PublicKey.findProgramAddressSync(seeds, programId)[0];
}

export function u64Le(value: bigint): Uint8Array {
  const bytes = new Uint8Array(8);
  new DataView(bytes.buffer).setBigUint64(0, value, true);
  return bytes;
}

export const configPda = () => pda([seed("config")]);
export const mintAuthorityPda = () => pda([seed("mint_authority")]);
export const profilePda = (owner: PublicKey) =>
  pda([seed("profile"), owner.toBytes()]);
export const cardPda = (mint: PublicKey) => pda([seed("card"), mint.toBytes()]);
export const matchPda = (creator: PublicKey, nonce: bigint) =>
  pda([seed("match"), creator.toBytes(), u64Le(nonce)]);
export const vaultPda = (match: PublicKey) =>
  pda([seed("vault"), match.toBytes()]);

/** Associated Token-2022 account of `owner` for `mint`. */
export function cardTokenAccount(owner: PublicKey, mint: PublicKey): PublicKey {
  return pda(
    [owner.toBytes(), TOKEN_2022_PROGRAM_ID.toBytes(), mint.toBytes()],
    ASSOCIATED_TOKEN_PROGRAM_ID,
  );
}
