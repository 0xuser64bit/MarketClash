"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import Link from "next/link";
import { useState } from "react";
import type { OwnedCard } from "@/chain/client";
import { addressUrl } from "@/chain/explorer";
import { CardImage } from "@/components/cards/card-image";
import { TiltCard } from "@/components/cards/tilt-card";
import { useOwnedCards } from "@/components/hooks/use-chain";
import { Reading } from "@/components/site/loader";
import { Button, buttonClass } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { Segmented } from "@/components/ui/segmented";
import { WalletButton } from "@/components/wallet/wallet-button";
import { RARITIES, REWARD_ODDS, asset, rarity } from "@/lib/rules";

/** Rarest first, then newest first (so a fresh reward card leads its rarity). */
export function sortCards(cards: readonly OwnedCard[]): OwnedCard[] {
  return [...cards].sort(
    (a, b) =>
      b.rarity - a.rarity ||
      (b.serial > a.serial ? 1 : b.serial < a.serial ? -1 : 0),
  );
}

type Grade = "all" | "0" | "1" | "2" | "3";

/** The player's cards as a binder, filtered by printing grade. */
export function Collection() {
  const { publicKey } = useWallet();
  const cards = useOwnedCards(publicKey);
  const [grade, setGrade] = useState<Grade>("all");

  if (!publicKey) {
    return (
      <section
        aria-labelledby="collection-connect"
        className="flex max-w-lg flex-col items-start gap-4"
      >
        <h2
          id="collection-connect"
          className="font-serif text-3xl leading-tight"
        >
          Connect to see your cards.
        </h2>
        <p className="leading-relaxed text-ink-2">
          Cards are tokens in your wallet, so the collection is read from the
          wallet you connect.
        </p>
        <WalletButton />
      </section>
    );
  }
  if (cards.loading) return <Reading label="Reading your cards from Solana…" />;
  if (cards.error && !cards.data) {
    return (
      <Notice
        tone="error"
        title="Could not read your cards"
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void cards.refresh()}
          >
            Try again
          </Button>
        }
      >
        <p>Solana did not answer. Your cards are onchain and safe.</p>
      </Notice>
    );
  }
  const owned = sortCards(cards.data ?? []);
  if (owned.length === 0) {
    return (
      <section
        aria-labelledby="collection-empty"
        className="flex max-w-lg flex-col items-start gap-4"
      >
        <h2 id="collection-empty" className="font-serif text-3xl leading-tight">
          No cards yet.
        </h2>
        <p className="leading-relaxed text-ink-2">
          Every player starts with three Common cards, free. Win matches to mint
          rarer ones.
        </p>
        <Link href="/play" className={buttonClass("primary", "no-underline")}>
          Claim your starter deck
        </Link>
      </section>
    );
  }

  const count = (index: number) =>
    owned.filter((c) => c.rarity === index).length;
  const shown =
    grade === "all" ? owned : owned.filter((c) => c.rarity === Number(grade));
  return (
    <div className="flex flex-col gap-10">
      <div className="max-w-2xl">
        <Segmented<Grade>
          legend="Printing grade"
          value={grade}
          onChange={setGrade}
          options={[
            { value: "all", label: `All ${owned.length}` },
            ...RARITIES.map((r) => ({
              value: String(r.index) as Grade,
              label: `${r.name} ${count(r.index)}`,
            })),
          ]}
        />
      </div>

      {shown.length === 0 ? (
        <p className="max-w-lg leading-relaxed text-ink-2">
          No {rarity(Number(grade)).name} cards yet. A reward card is{" "}
          {rarity(Number(grade)).name} {REWARD_ODDS[Number(grade)]}% of the
          time: win a match, then claim it from the result.
        </p>
      ) : (
        <ul className="grid grid-cols-2 gap-x-6 gap-y-12 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {shown.map((card) => {
            const a = asset(card.asset);
            const r = rarity(card.rarity);
            const serial = `No. ${card.serial.toString().padStart(4, "0")}`;
            return (
              <li key={card.mint.toBase58()} className="flex flex-col gap-3">
                <TiltCard>
                  <CardImage
                    assetIndex={card.asset}
                    rarityIndex={card.rarity}
                    width={200}
                    className="w-full rounded-card shadow-card"
                  />
                </TiltCard>
                <div className="flex flex-col gap-1">
                  <p className="flex items-baseline justify-between gap-2">
                    <span className="figure text-sm text-ink">{serial}</span>
                    <span className="caps">
                      {card.origin === 0 ? "Starter" : "Reward"}
                    </span>
                  </p>
                  <p className="text-sm text-ink-2">
                    {a.name} · <span className="figure">{r.leverage}×</span>
                  </p>
                  <a
                    href={addressUrl(card.mint)}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs text-ink-3 hover:text-ink"
                    aria-label={`Mint of ${a.symbol} ${r.name} ${serial} on the explorer`}
                  >
                    Mint ↗
                  </a>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
