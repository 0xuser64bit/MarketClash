"use client";

import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { LAMPORTS_PER_SOL, type PublicKey } from "@solana/web3.js";
import { fetchOwnedCards } from "@/chain/client";
import { baseConnection } from "@/chain/connections";
import { missingStarters } from "@/chain/onboarding";
import {
  useOwnedCards,
  useProfile,
  useProgram,
} from "@/components/hooks/use-chain";
import { usePoll } from "@/components/hooks/use-poll";
import { WalletButton } from "@/components/wallet/wallet-button";
import { RULES, formatPnl } from "@/lib/rules";
import { CreateMatch } from "./create-match";
import { MyMatches, OpenMatches } from "./match-lists";
import { FaucetHint, Onboarding } from "./onboarding";
import { Panel } from "./panel";

function useBalance(owner: PublicKey | null) {
  const { connection } = useConnection();
  return usePoll(
    owner ? `balance:${owner.toBase58()}` : null,
    () => connection.getBalance(owner as PublicKey),
    15_000,
  );
}

async function waitForCards(
  program: ReturnType<typeof useProgram>,
  owner: PublicKey,
  count: number,
): Promise<void> {
  for (let attempt = 0; attempt < 15; attempt += 1) {
    const owned = await fetchOwnedCards(program, baseConnection(), owner).catch(
      () => [],
    );
    if (owned.length >= count) return;
    await new Promise((resolve) => setTimeout(resolve, 1_000));
  }
}

/** The play hub: onboarding, creating and joining matches, and your match history. */
export function Lobby() {
  const { publicKey } = useWallet();
  const program = useProgram();
  const profile = useProfile(publicKey);
  const cards = useOwnedCards(publicKey);
  const balance = useBalance(publicKey);

  if (!publicKey) {
    return (
      <Panel title="Connect to play">
        <p className="mb-4 text-foreground/70">
          Market Clash runs on Solana devnet. Connect a wallet to claim three
          free starter cards and enter the arena.
        </p>
        <WalletButton />
      </Panel>
    );
  }

  if (profile.loading || cards.loading) {
    return (
      <p className="text-foreground/60" aria-live="polite">
        Loading your profile…
      </p>
    );
  }

  const needsOnboarding =
    !profile.data || missingStarters(profile.data).length > 0;
  if (needsOnboarding) {
    return (
      <Onboarding
        hasProfile={Boolean(profile.data)}
        balance={balance.data}
        onFunded={balance.refresh}
        onDone={async () => {
          // RPC reads can trail a confirmed transaction by a moment: wait for the cards.
          await waitForCards(program, publicKey, RULES.loadoutSize);
          await Promise.all([
            profile.refresh(),
            cards.refresh(),
            balance.refresh(),
          ]);
        }}
      />
    );
  }

  const p = profile.data;
  return (
    <div className="flex flex-col gap-6">
      {p && (
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {[
            ["Rating", String(p.rating)],
            ["Record", `${p.wins}W ${p.losses}L ${p.draws}D`],
            ["Total PnL", formatPnl(p.totalPnlCents)],
            ["Cards", String(cards.data?.length ?? 0)],
            [
              "Balance",
              balance.data === undefined
                ? "…"
                : `${(balance.data / LAMPORTS_PER_SOL).toFixed(3)} SOL`,
            ],
          ].map(([label, value]) => (
            <div
              key={label}
              className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3"
            >
              <dt className="text-xs tracking-wide text-foreground/50 uppercase">
                {label}
              </dt>
              <dd className="mt-1 text-lg font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {balance.data !== undefined && balance.data < 0.02 * LAMPORTS_PER_SOL && (
        <FaucetHint onFunded={balance.refresh} />
      )}
      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <CreateMatch cards={cards.data ?? []} />
        <div className="flex flex-col gap-6">
          <OpenMatches cards={cards.data ?? []} />
          <MyMatches />
        </div>
      </div>
    </div>
  );
}
