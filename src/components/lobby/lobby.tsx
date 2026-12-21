"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import { LAMPORTS_PER_SOL, type PublicKey } from "@solana/web3.js";
import { fetchOwnedCards } from "@/chain/client";
import { baseConnection } from "@/chain/connections";
import { missingStarters } from "@/chain/onboarding";
import {
  useBalance,
  useOwnedCards,
  useProfile,
  useProgram,
} from "@/components/hooks/use-chain";
import { PageGate } from "@/components/site/page-loader";
import { RecordStrip } from "@/components/profile/record-strip";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { WalletButton } from "@/components/wallet/wallet-button";
import { HAS_HOUSE_BOT } from "@/lib/house-bots";
import { RULES } from "@/lib/rules";
import { CreateMatch } from "./create-match";
import { MyMatches, OpenMatches } from "./match-lists";
import { FaucetHint, Onboarding, StarterDeck } from "./onboarding";

const HOUSE_BOT = HAS_HOUSE_BOT;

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

/**
 * The play hub: onboarding when the wallet is new, then a table with the new-match
 * builder on the left and the live lists (open seats, your matches) on the right.
 */
export function Lobby() {
  const { publicKey } = useWallet();
  const program = useProgram();
  const profile = useProfile(publicKey);
  const cards = useOwnedCards(publicKey);
  const balance = useBalance(publicKey);

  if (!publicKey) {
    return (
      <section
        aria-labelledby="connect-title"
        className="overflow-hidden rounded-sm border border-line-strong bg-raised"
      >
        <div className="grid items-center gap-10 p-6 sm:p-10 lg:grid-cols-[1.05fr_0.95fr] lg:gap-12">
          <div className="flex flex-col items-start gap-6">
            <p className="caps">Step 1 of 2</p>
            <h2
              id="connect-title"
              className="font-serif text-4xl leading-[1.02] tracking-[-0.02em] sm:text-5xl"
            >
              Connect to play
            </h2>
            <p className="max-w-md leading-relaxed text-ink-2">
              Bring any Solana wallet, or open the guest wallet: it lives in
              this browser and needs no install.
            </p>
            <ol className="flex w-full max-w-md flex-col border-t border-line">
              {[
                [
                  "Connect",
                  "Guest wallet is one click; Phantom, Backpack or Solflare work too.",
                ],
                [
                  "Claim three cards",
                  "One signature mints SOL, BTC and ETH Commons.",
                ],
                [
                  "Take a seat",
                  HOUSE_BOT
                    ? "Play the house bot in seconds, or take an open seat."
                    : "Open a match for anyone, or invite one wallet.",
                ],
              ].map(([title, body], i) => (
                <li
                  key={title}
                  className="grid grid-cols-[2rem_1fr] gap-x-2 border-b border-line py-3.5"
                >
                  <span className="figure text-sm text-ink-3">0{i + 1}</span>
                  <span className="flex flex-col gap-0.5">
                    <span className="text-sm font-medium text-ink">
                      {title}
                    </span>
                    <span className="text-sm leading-relaxed text-ink-3">
                      {body}
                    </span>
                  </span>
                </li>
              ))}
            </ol>
            <WalletButton />
          </div>
          <div className="flex items-center justify-center py-2 lg:py-4">
            <StarterDeck />
          </div>
        </div>
      </section>
    );
  }

  if (profile.loading || cards.loading) {
    return <PageGate label="Reading your profile from Solana…" />;
  }

  if ((profile.error && !profile.data) || (cards.error && !cards.data)) {
    return (
      <Notice
        tone="error"
        title="Could not read your player account"
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              void profile.refresh();
              void cards.refresh();
            }}
          >
            Try again
          </Button>
        }
      >
        <p>
          Solana did not answer. Your cards and matches are onchain and safe.
        </p>
      </Notice>
    );
  }

  const needsOnboarding =
    !profile.data || missingStarters(profile.data).length > 0;
  if (needsOnboarding) {
    return (
      <Onboarding
        profile={profile.data ?? null}
        balance={balance.data}
        balanceError={balance.error}
        onRefreshBalance={balance.refresh}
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
    <div className="flex flex-col gap-8">
      {p && (
        <RecordStrip
          profile={p}
          cards={cards.data?.length ?? 0}
          balance={balance.data}
        />
      )}
      {balance.data !== undefined && balance.data < 0.02 * LAMPORTS_PER_SOL && (
        <FaucetHint onFunded={balance.refresh} />
      )}
      <div className="grid items-start gap-12 lg:grid-cols-[minmax(0,1.32fr)_minmax(0,0.88fr)] lg:gap-12 xl:gap-16">
        <CreateMatch cards={cards.data ?? []} />
        <div className="flex min-w-0 flex-col gap-10">
          <OpenMatches cards={cards.data ?? []} />
          <MyMatches />
        </div>
      </div>
    </div>
  );
}
