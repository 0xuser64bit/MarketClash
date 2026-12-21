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
      <p>
        Devnet SOL is free test money with no value. Matches need a little for
        fees and rent.
      </p>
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
      className="grid items-center gap-12 lg:grid-cols-2"
    >
      <div className="flex flex-col items-start gap-6">
        <p className="caps">Step 2 of 2</p>
        <h2
          id="claim-title"
          className="font-serif text-3xl leading-tight sm:text-4xl"
        >
          Claim your starter deck
        </h2>
        <p className="max-w-lg leading-relaxed text-ink-2">
          {hasProfile
            ? "Finish claiming three Common cards"
            : "One transaction creates your player profile and mints three Common cards"}
          : SOL, BTC and ETH at {rarity(0).leverage}× leverage. They are
          Token-2022 NFTs in your wallet. Win matches to mint rarer ones.
        </p>
        {short && (
          <p className="text-sm text-ink-3">
            Your wallet is nearly empty, so the button first asks the faucet for
            free devnet SOL.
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
            effect="Creates your profile and mints three cards in one transaction. You pay their account rent in devnet SOL."
          />
        )}
        <ErrorText error={error} />
      </div>
      <StarterDeck />
    </section>
  );
}

/** The three Common cards every new player claims, laid out like a dealt hand. */
export function StarterDeck() {
  return (
    <ul
      aria-label="Starter deck"
      className="mx-auto grid w-full max-w-md grid-cols-3 gap-4"
    >
      {[0, 1, 2].map((a, i) => (
        <li
          key={a}
          className={`motion-safe:animate-deal ${i === 1 ? "-translate-y-4" : ""}`}
          style={{ animationDelay: `${80 + i * 100}ms` }}
        >
          <TiltCard>
            <CardImage
              assetIndex={a}
              rarityIndex={0}
              width={140}
              className="w-full rounded-card shadow-card"
            />
          </TiltCard>
          <p className="mt-3 text-center text-xs text-ink-3">{asset(a).name}</p>
        </li>
      ))}
    </ul>
  );
}
