"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import { LAMPORTS_PER_SOL } from "@solana/web3.js";
import { useState } from "react";
import { baseConnection } from "@/chain/connections";
import { requestDevnetSol } from "@/chain/faucet";
import { onboard } from "@/chain/onboarding";
import {
  requireSigner,
  useProfile,
  useProgram,
  useSigner,
} from "@/components/hooks/use-chain";
import { Button } from "@/components/ui/button";
import { SigningNote } from "@/components/ui/signing-note";
import { shortKey } from "@/components/wallet/wallet-button";
import { cardImagePath } from "@/lib/card-art";
import { asset, rarity } from "@/lib/rules";
import { ErrorText, Panel } from "./panel";

export function FaucetHint({ onFunded }: { onFunded: () => Promise<void> }) {
  const { publicKey } = useWallet();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const fund = async () => {
    if (!publicKey) return;
    setBusy(true);
    setError(null);
    try {
      await requestDevnetSol(baseConnection(), publicKey);
      await onFunded();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-amber-300/30 bg-amber-300/10 px-4 py-3 text-sm text-amber-100 sm:flex-row sm:items-center sm:justify-between">
      <p>
        Your devnet balance is low. Devnet SOL is free test money with no real
        value.
      </p>
      <div className="flex items-center gap-3">
        <Button variant="secondary" onClick={() => void fund()} disabled={busy}>
          {busy ? "Requesting…" : "Get 1 devnet SOL"}
        </Button>
        <a
          className="underline"
          href="https://faucet.solana.com"
          target="_blank"
          rel="noreferrer"
        >
          Other faucet
        </a>
      </div>
      <ErrorText error={error} />
    </div>
  );
}

/** Below this, onboarding first asks the faucet for devnet SOL. */
const ONBOARDING_MIN_LAMPORTS = 0.05 * LAMPORTS_PER_SOL;

export function Onboarding({
  hasProfile,
  balance,
  onFunded,
  onDone,
}: {
  hasProfile: boolean;
  balance: number | undefined;
  onFunded: () => Promise<void>;
  onDone: () => Promise<void>;
}) {
  const program = useProgram();
  const signer = useSigner();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const profile = useProfile(signer?.publicKey ?? null);

  const run = async () => {
    setError(null);
    try {
      const wallet = requireSigner(signer);
      if (balance !== undefined && balance < ONBOARDING_MIN_LAMPORTS) {
        setBusy("Getting devnet SOL…");
        await requestDevnetSol(baseConnection(), wallet.publicKey);
        await onFunded();
      }
      setBusy("Waiting for wallet…");
      await onboard(program, wallet, baseConnection(), profile.data ?? null);
      await onDone();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(null);
    }
  };

  return (
    <Panel title="Claim your starter deck">
      <div className="flex flex-col gap-5 md:flex-row md:items-center">
        <div className="flex gap-2">
          {[0, 1, 2].map((a) => (
            <div key={a} className="w-20">
              {/* eslint-disable-next-line @next/next/no-img-element -- static SVG card art */}
              <img
                src={cardImagePath(a, 0)}
                alt={`${asset(a).symbol} Common card`}
              />
            </div>
          ))}
        </div>
        <div className="flex flex-1 flex-col gap-3">
          <p className="text-foreground/75">
            {hasProfile
              ? "Finish claiming"
              : "Create your player profile and claim"}{" "}
            three Common cards (SOL, BTC and ETH at {rarity(0).leverage}x
            leverage). They are Token-2022 NFTs in your wallet; win matches to
            earn rarer ones.
          </p>
          {balance !== undefined && balance < ONBOARDING_MIN_LAMPORTS && (
            <p className="text-sm text-amber-100/80">
              New here? The button first requests free devnet SOL from the
              faucet.
            </p>
          )}
          <div>
            <Button onClick={() => void run()} disabled={busy !== null}>
              {busy ??
                (hasProfile
                  ? "Claim starter cards"
                  : "Create profile & claim cards")}
            </Button>
          </div>
          {signer && (
            <SigningNote
              payer={shortKey(signer.publicKey.toBase58())}
              effect="One transaction creates your profile and mints three cards. You pay their account rent in devnet SOL."
            />
          )}
          <ErrorText error={error} />
        </div>
      </div>
    </Panel>
  );
}
