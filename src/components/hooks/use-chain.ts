"use client";

import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import type { PublicKey, Transaction } from "@solana/web3.js";
import { useMemo } from "react";
import {
  fetchConfig,
  fetchMatches,
  fetchOwnedCards,
  fetchProfile,
  fetchProfiles,
} from "@/chain/client";
import { baseConnection } from "@/chain/connections";
import { type MarketClashProgram, programFor } from "@/chain/program";
import type { TransactionSigner } from "@/chain/tx";
import { AppError, isAppError } from "@/lib/errors";
import { usePoll } from "./use-poll";

let program: MarketClashProgram | undefined;

/** The shared program client (instruction builders and account coder). */
export function useProgram(): MarketClashProgram {
  program ??= programFor(baseConnection());
  return program;
}

/** The connected wallet as a transaction signer, or null when none is connected. */
export function useSigner(): TransactionSigner | null {
  const { publicKey, signTransaction } = useWallet();
  return useMemo(() => {
    if (!publicKey || !signTransaction) return null;
    return {
      publicKey,
      signTransaction: (tx: Transaction) => signTransaction(tx),
    };
  }, [publicKey, signTransaction]);
}

export function requireSigner(
  signer: TransactionSigner | null,
): TransactionSigner {
  if (!signer)
    throw new AppError("WALLET_UNAVAILABLE", "Connect a wallet first.");
  return signer;
}

/** A message safe to show: AppError reasons are curated, anything else is generic. */
export function userMessage(error: unknown): string {
  return isAppError(error)
    ? error.message
    : "Something went wrong. Please try again.";
}

export function useConfig() {
  const p = useProgram();
  return usePoll("config", () => fetchConfig(p, baseConnection()), 30_000);
}

/** The wallet's SOL balance, polled slowly; undefined until the first answer. */
export function useBalance(owner: PublicKey | null) {
  const { connection } = useConnection();
  return usePoll(
    owner ? `balance:${owner.toBase58()}` : null,
    () => connection.getBalance(owner as PublicKey),
    15_000,
  );
}

export function useProfile(owner: PublicKey | null) {
  const p = useProgram();
  return usePoll(owner ? `profile:${owner.toBase58()}` : null, () =>
    fetchProfile(p, baseConnection(), owner as PublicKey),
  );
}

export function useOwnedCards(owner: PublicKey | null) {
  const p = useProgram();
  return usePoll(owner ? `cards:${owner.toBase58()}` : null, () =>
    fetchOwnedCards(p, baseConnection(), owner as PublicKey),
  );
}

export function useOpenMatches() {
  const p = useProgram();
  return usePoll(
    "open-matches",
    () => fetchMatches(p, baseConnection(), { status: "open" }),
    5_000,
  );
}

/** Matches on Solana where `owner` holds either seat (delegated ones live on an ER). */
export function usePlayerMatches(owner: PublicKey | null) {
  const p = useProgram();
  return usePoll(
    owner ? `matches:${owner.toBase58()}` : null,
    async () => {
      const key = owner as PublicKey;
      const [asCreator, asJoiner] = await Promise.all([
        fetchMatches(p, baseConnection(), { player: key, seat: 0 }),
        fetchMatches(p, baseConnection(), { player: key, seat: 1 }),
      ]);
      return [...asCreator, ...asJoiner].sort(
        (a, b) => b.createdAt - a.createdAt,
      );
    },
    10_000,
  );
}

export function useProfiles() {
  const p = useProgram();
  return usePoll("profiles", () => fetchProfiles(p, baseConnection()), 30_000);
}
