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
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { WalletButton } from "@/components/wallet/wallet-button";
import { env } from "@/env";
import { RULES, formatPnl } from "@/lib/rules";
import { CreateMatch } from "./create-match";
import { MyMatches, OpenMatches } from "./match-lists";
import { FaucetHint, Onboarding, StarterDeck } from "./onboarding";

const HOUSE_BOT = env.NEXT_PUBLIC_HOUSE_BOT;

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
      <section
        aria-labelledby="connect-title"
        className="grid items-center gap-12 lg:grid-cols-2"
      >
        <div className="flex flex-col items-start gap-6">
          <p className="caps">Step 1 of 2</p>
          <h2
            id="connect-title"
            className="font-serif text-3xl leading-tight sm:text-4xl"
          >
            Connect to play
          </h2>
          <ol className="flex w-full max-w-lg flex-col border-t border-line">
            {[
              [
                "Connect a wallet",
                "The guest wallet needs no install. Phantom, Backpack or Solflare work too, switched to devnet.",
              ],
              [
                "Claim three free cards",
                "One signature mints SOL, BTC and ETH Commons into your wallet.",
              ],
              [
                "Take a seat",
                HOUSE_BOT
                  ? "Play the house bot, which joins in seconds, or anyone in the lobby."
                  : "Open a match for anyone in the lobby, or invite a wallet.",
              ],
            ].map(([title, body], i) => (
              <li
                key={title}
                className="grid grid-cols-[2rem_1fr] gap-x-2 border-b border-line py-4"
              >
                <span className="figure text-sm text-ink-3">0{i + 1}</span>
                <span className="flex flex-col gap-1">
                  <span className="text-ink">{title}</span>
                  <span className="text-sm leading-relaxed text-ink-3">
                    {body}
                  </span>
                </span>
              </li>
            ))}
          </ol>
          <WalletButton />
        </div>
        <StarterDeck />
      </section>
    );
  }

  if (profile.loading || cards.loading) {
    return (
      <p className="text-ink-3" aria-live="polite">
        Reading your profile from Solana…
      </p>
    );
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
    <div className="flex flex-col gap-12">
      {p && (
        <section aria-labelledby="record-title">
          <h2 id="record-title" className="sr-only">
            Your record
          </h2>
          <dl className="grid grid-cols-2 gap-px border-y border-line bg-line sm:grid-cols-5">
            {(
              [
                ["Rating", String(p.rating), "text-ink"],
                ["Record", `${p.wins}W ${p.losses}L ${p.draws}D`, "text-ink"],
                [
                  "Total PnL",
                  formatPnl(p.totalPnlCents),
                  p.totalPnlCents > 0
                    ? "text-gain"
                    : p.totalPnlCents < 0
                      ? "text-loss"
                      : "text-ink",
                ],
                ["Cards", String(cards.data?.length ?? 0), "text-ink"],
                [
                  "Balance",
                  balance.data === undefined
                    ? "…"
                    : `${(balance.data / LAMPORTS_PER_SOL).toFixed(3)} SOL`,
                  "text-ink",
                ],
              ] as const
            ).map(([label, value, tone]) => (
              <div
                key={label}
                className="flex flex-col gap-1 bg-ground py-4 pl-4 odd:pl-0 last:col-span-2 sm:odd:pl-4 sm:first:pl-0 sm:last:col-span-1"
              >
                <dt className="caps">{label}</dt>
                <dd className={`figure text-xl ${tone}`}>{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      {balance.data !== undefined && balance.data < 0.02 * LAMPORTS_PER_SOL && (
        <FaucetHint onFunded={balance.refresh} />
      )}
      <div className="grid grid-cols-1 gap-16 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:gap-14">
        <CreateMatch cards={cards.data ?? []} />
        <div className="flex flex-col gap-14">
          <OpenMatches cards={cards.data ?? []} />
          <MyMatches />
        </div>
      </div>
    </div>
  );
}
