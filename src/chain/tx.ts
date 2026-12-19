/**
 * Building, signing and confirming transactions on Solana or an Ephemeral Rollup. The
 * connection decides the layer: an ER connection gets an ER blockhash, so a transaction
 * is never sent to the wrong layer by accident.
 */

import {
  type BlockhashWithExpiryBlockHeight,
  type Connection,
  type Keypair,
  type PublicKey,
  Transaction,
  type TransactionInstruction,
  VersionedTransaction,
} from "@solana/web3.js";
import { AppError, serializeError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import idlJson from "./idl/market_clash.json";

/** Anything that can sign a legacy transaction: a wallet adapter or a keypair wrapper. */
export interface TransactionSigner {
  readonly publicKey: PublicKey;
  signTransaction(tx: Transaction): Promise<Transaction>;
}

export function keypairSigner(keypair: Keypair): TransactionSigner {
  return {
    publicKey: keypair.publicKey,
    signTransaction(tx) {
      tx.partialSign(keypair);
      return Promise.resolve(tx);
    },
  };
}

const log = logger.child({ scope: "tx" });

const PROGRAM_ERRORS = new Map(
  (idlJson.errors as { code: number; name: string; msg: string }[]).map((e) => [
    e.code,
    e,
  ]),
);

/** Human-readable reason for a failed market_clash transaction, from its error or logs. */
export function describeFailure(
  err: unknown,
  logs: readonly string[] = [],
): string {
  const text = [JSON.stringify(err) ?? "", ...logs].join("\n");
  const custom = /custom program error: 0x([0-9a-f]+)/i.exec(text);
  const anchorCode = /"Custom":\s*(\d+)/.exec(text);
  const code = custom?.[1]
    ? Number.parseInt(custom[1], 16)
    : anchorCode?.[1]
      ? Number(anchorCode[1])
      : undefined;
  const known = code === undefined ? undefined : PROGRAM_ERRORS.get(code);
  if (known) return `${known.msg} (${known.name})`;
  const anchorLog = logs.find((line) => line.includes("Error Message:"));
  if (anchorLog)
    return anchorLog.slice(anchorLog.indexOf("Error Message:") + 14).trim();
  return code === undefined
    ? "The transaction failed."
    : `Program error ${code}.`;
}

export interface SendOptions {
  /** Extra keypairs that must sign (new mints, session keys). */
  readonly signers?: readonly Keypair[];
  /** Fee payer; defaults to the signer. */
  readonly feePayer?: PublicKey;
  /**
   * Ephemeral Rollups execute a transaction during preflight and return its error from
   * `sendTransaction`, so a successful send already means it ran. Set this for ER
   * connections to skip the separate confirmation round-trip.
   */
  readonly executedOnSend?: boolean;
  /** Source of a recent blockhash (e.g. a `BlockhashCache`); defaults to fetching one. */
  readonly getBlockhash?: () => Promise<BlockhashWithExpiryBlockHeight>;
  /**
   * Simulate before asking for a signature, so a transaction that would fail never
   * reaches the wallet. Defaults to on, except with `executedOnSend` (ER moves are
   * executed by their preflight already and must stay fast).
   */
  readonly simulate?: boolean;
}

/**
 * Runs `tx` through `simulateTransaction` without signatures. Throws the program's
 * reason when it would fail; an unreachable simulation is logged and ignored, since
 * the send's own preflight checks the transaction again.
 */
async function simulateFirst(
  connection: Connection,
  tx: Transaction,
): Promise<void> {
  let result;
  try {
    result = await connection.simulateTransaction(
      new VersionedTransaction(tx.compileMessage()),
      { sigVerify: false, commitment: "confirmed" },
    );
  } catch (err) {
    log.debug("Simulation unavailable", { err: serializeError(err) });
    return;
  }
  if (result.value.err) {
    throw new AppError(
      "TRANSACTION_FAILED",
      describeFailure(result.value.err, result.value.logs ?? []),
    );
  }
}

/**
 * Signs `instructions` with `signer` (plus any extra keypairs), sends them through
 * `connection` and waits for confirmation. Throws `AppError("TRANSACTION_FAILED")` with
 * the program's reason on failure.
 */
export async function sendInstructions(
  connection: Connection,
  signer: TransactionSigner,
  instructions: readonly TransactionInstruction[],
  options: SendOptions = {},
): Promise<string> {
  const { blockhash, lastValidBlockHeight } = await (options.getBlockhash?.() ??
    connection.getLatestBlockhash("confirmed"));
  const tx = new Transaction({
    feePayer: options.feePayer ?? signer.publicKey,
    blockhash,
    lastValidBlockHeight,
  }).add(...instructions);
  if (options.simulate ?? !options.executedOnSend) {
    await simulateFirst(connection, tx);
  }
  if (options.signers?.length) tx.partialSign(...options.signers);

  let signed: Transaction;
  try {
    signed = await signer.signTransaction(tx);
  } catch (cause) {
    throw new AppError(
      "WALLET_UNAVAILABLE",
      "The wallet did not sign the transaction.",
      {
        cause,
      },
    );
  }

  let signature: string;
  try {
    signature = await connection.sendRawTransaction(signed.serialize(), {
      preflightCommitment: "confirmed",
    });
  } catch (cause) {
    const logs = (cause as { logs?: string[] }).logs ?? [];
    throw new AppError("TRANSACTION_FAILED", describeFailure(cause, logs), {
      cause,
    });
  }
  if (options.executedOnSend) return signature;

  const result = await connection
    .confirmTransaction(
      { signature, blockhash, lastValidBlockHeight },
      "confirmed",
    )
    .catch((cause: unknown) => {
      throw new AppError(
        "TRANSACTION_FAILED",
        "The transaction did not confirm in time.",
        {
          cause,
        },
      );
    });
  if (result.value.err) {
    const details = await connection
      .getTransaction(signature, {
        commitment: "confirmed",
        maxSupportedTransactionVersion: 0,
      })
      .catch(() => null);
    throw new AppError(
      "TRANSACTION_FAILED",
      describeFailure(result.value.err, details?.meta?.logMessages ?? []),
    );
  }
  return signature;
}
