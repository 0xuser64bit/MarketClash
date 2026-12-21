"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import { LAMPORTS_PER_SOL } from "@solana/web3.js";
import { useState } from "react";
import type { ProfileView } from "@/chain/client";
import { baseConnection } from "@/chain/connections";
import { requestDevnetSol } from "@/chain/faucet";
import { onboard } from "@/chain/onboarding";
import {
  requireSigner,
  useProgram,
  useSigner,
} from "@/components/hooks/use-chain";
import { CardImage } from "@/components/cards/card-image";
import { TiltCard } from "@/components/cards/tilt-card";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { SigningNote } from "@/components/ui/signing-note";
import { shortKey } from "@/components/wallet/wallet-button";
import { asset, rarity } from "@/lib/rules";
import { ErrorText } from "./panel";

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
    <Notice
      tone="attention"
      title="Your devnet balance is low"
      actions={
        <>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void fund()}
            disabled={busy}
          >
            {busy ? "Requesting…" : "Get 1 devnet SOL"}
          </Button>
          <a
            className="text-sm text-ink-2 underline hover:text-ink"
            href="https://faucet.solana.com"
            target="_blank"
            rel="noreferrer"
          >
            Other faucet ↗
          </a>
        </>
      }
    >
      <p>Devnet SOL is free test money for fees and match rent.</p>
      <ErrorText error={error} />
    </Notice>
  );
}

/** Below this, onboarding first asks the faucet for devnet SOL. */
const ONBOARDING_MIN_LAMPORTS = 0.05 * LAMPORTS_PER_SOL;

export function Onboarding({
  profile,
  balance,
  balanceError,
  onRefreshBalance,
  onFunded,
  onDone,
}: {
  /** The profile the lobby already read; null when the wallet has none yet. */
  profile: ProfileView | null;
  balance: number | undefined;
  balanceError?: unknown;
  onRefreshBalance?: () => Promise<void>;
  onFunded: () => Promise<void>;
  onDone: () => Promise<void>;
}) {
  const program = useProgram();
  const signer = useSigner();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const hasProfile = profile !== null;
  const checkingBalance = balance === undefined;
  const balanceFailed = checkingBalance && Boolean(balanceError);

  const run = async () => {
    if (checkingBalance) return;
    setError(null);
    try {
      const wallet = requireSigner(signer);
      if (balance < ONBOARDING_MIN_LAMPORTS) {
        setBusy("Getting devnet SOL…");
        await requestDevnetSol(baseConnection(), wallet.publicKey);
        await onFunded();
      }
      setBusy("Waiting for wallet…");
      await onboard(program, wallet, baseConnection(), profile);
      await onDone();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(null);
    }
  };

  const short = balance !== undefined && balance < ONBOARDING_MIN_LAMPORTS;
  return (
    <section
      aria-labelledby="claim-title"
      className="overflow-hidden rounded-sm border border-line-strong bg-raised"
    >
      <div className="grid items-center gap-10 p-6 sm:p-10 lg:grid-cols-[1.05fr_0.95fr] lg:gap-12">
        <div className="flex flex-col items-start gap-6">
          <p className="caps">Step 2 of 2</p>
          <h2
            id="claim-title"
            className="font-serif text-4xl leading-[1.02] tracking-[-0.02em] sm:text-5xl"
          >
            Claim your starter deck
          </h2>
          <p className="max-w-md leading-relaxed text-ink-2">
            {hasProfile
              ? "Finish claiming your three starter Commons."
              : `One signature creates your profile and mints three Commons: SOL, BTC and ETH at ${rarity(0).leverage}× leverage.`}{" "}
            Win matches to mint rarer cards.
          </p>
          {short && (
            <p className="text-sm text-ink-3">
              Your wallet is nearly empty, so the button first asks the faucet
              for free devnet SOL.
            </p>
          )}
          {balanceFailed && (
            <p role="alert" className="text-sm leading-relaxed text-loss">
              Could not read your balance. Try again to check it.
            </p>
          )}
          <Button
            size="lg"
            onClick={() => {
              if (balanceFailed) void onRefreshBalance?.();
              else void run();
            }}
            disabled={busy !== null || (checkingBalance && !balanceFailed)}
          >
            {busy ??
              (balanceFailed
                ? "Try again"
                : checkingBalance
                  ? "Checking balance…"
                  : hasProfile
                    ? "Claim starter cards"
                    : "Create profile & claim cards")}
          </Button>
          {signer && (
            <SigningNote
              payer={shortKey(signer.publicKey.toBase58())}
              effect="Creates your profile and mints three cards in one transaction."
            />
          )}
          <ErrorText error={error} />
        </div>
        <div className="flex items-center justify-center py-2 lg:py-4">
          <StarterDeck />
        </div>
      </div>
    </section>
  );
}

/** The three Common cards every new player claims, fanned like a dealt hand. */
export function StarterDeck() {
  return (
    <ul
      aria-label="Starter deck"
      className="mx-auto grid w-full max-w-md grid-cols-3 items-end gap-2 sm:gap-4"
    >
      {[0, 1, 2].map((a, i) => (
        <li
          key={a}
          className={`motion-safe:animate-deal ${
            i === 0 ? "-rotate-5" : i === 1 ? "z-10 -translate-y-5" : "rotate-5"
          }`}
          style={{ animationDelay: `${80 + i * 100}ms` }}
        >
          <TiltCard>
            <CardImage
              assetIndex={a}
              rarityIndex={0}
              width={180}
              preload={i === 1}
              className="w-full rounded-card shadow-card"
            />
          </TiltCard>
          <p className="mt-3 text-center text-xs text-ink-3">
            {asset(a).name} ·{" "}
            <span className="figure">{rarity(0).leverage}×</span>
          </p>
        </li>
      ))}
    </ul>
  );
}
