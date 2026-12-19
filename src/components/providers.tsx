"use client";

import type { WalletError } from "@solana/wallet-adapter-base";
import {
  ConnectionProvider,
  WalletProvider,
} from "@solana/wallet-adapter-react";
import { type ReactNode, useCallback, useMemo } from "react";
import {
  assertTestCluster,
  baseConnection,
  baseRpcUrl,
} from "@/chain/connections";
import { GuestWalletAdapter } from "@/components/wallet/guest-wallet";
import { env } from "@/env";
import { serializeError } from "@/lib/errors";
import { logger } from "@/lib/logger";

const log = logger.child({ scope: "wallet" });

/**
 * Wallet and connection context. Wallets are discovered through the Wallet Standard
 * (Phantom, Backpack, Solflare, ...), so no per-wallet adapter packages are bundled. Off
 * mainnet a guest wallet is offered too, so anyone can play without installing one
 * (ADR 0013; the adapter also refuses mainnet itself).
 */
export function Providers({ children }: { children: ReactNode }) {
  const endpoint = useMemo(() => baseRpcUrl(), []);
  const wallets = useMemo(
    () =>
      env.NEXT_PUBLIC_SOLANA_CLUSTER === "mainnet-beta"
        ? []
        : [
            new GuestWalletAdapter({
              cluster: env.NEXT_PUBLIC_SOLANA_CLUSTER,
              verifyCluster: () => assertTestCluster(baseConnection()),
            }),
          ],
    [],
  );
  const onError = useCallback((error: WalletError) => {
    log.warn("Wallet error", { err: serializeError(error) });
  }, []);
  return (
    <ConnectionProvider
      endpoint={endpoint}
      config={{ commitment: "confirmed" }}
    >
      <WalletProvider wallets={wallets} autoConnect onError={onError}>
        {children}
      </WalletProvider>
    </ConnectionProvider>
  );
}
