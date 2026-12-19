"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import Link from "next/link";
import { addressUrl } from "@/chain/explorer";
import { CardTile } from "@/components/cards/card-tile";
import { useOwnedCards } from "@/components/hooks/use-chain";
import { WalletButton } from "@/components/wallet/wallet-button";
import type { OwnedCard } from "@/chain/client";
import { RARITIES, asset, rarity } from "@/lib/rules";

/** Rarest first, then newest first (so a fresh reward card leads its rarity). */
export function sortCards(cards: readonly OwnedCard[]): OwnedCard[] {
  return [...cards].sort(
    (a, b) =>
      b.rarity - a.rarity ||
      (b.serial > a.serial ? 1 : b.serial < a.serial ? -1 : 0),
  );
}

export function Collection() {
  const { publicKey } = useWallet();
  const cards = useOwnedCards(publicKey);

  if (!publicKey) {
    return (
      <div className="flex flex-col items-start gap-4">
        <p className="text-foreground/70">
          Connect a wallet to see your cards.
        </p>
        <WalletButton />
      </div>
    );
  }
  if (cards.loading)
    return <p className="text-foreground/60">Loading cards…</p>;
  const owned = sortCards(cards.data ?? []);
  if (owned.length === 0) {
    return (
      <p className="text-foreground/70">
        No cards yet.{" "}
        <Link href="/play" className="text-violet-300 underline">
          Claim your free starter deck
        </Link>
        .
      </p>
    );
  }

  const counts = RARITIES.map(
    (r) => owned.filter((c) => c.rarity === r.index).length,
  );
  return (
    <div className="flex flex-col gap-6">
      <ul className="flex flex-wrap gap-2 text-sm" aria-label="Cards by rarity">
        {RARITIES.map((r, i) => (
          <li
            key={r.name}
            className="rounded-full border border-white/10 px-3 py-1"
            style={{ color: r.color }}
          >
            {r.name}: {counts[i]}
          </li>
        ))}
      </ul>
      <ul className="grid grid-cols-2 gap-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
        {owned.map((card) => (
          <li
            key={card.mint.toBase58()}
            className="flex flex-col items-center gap-2"
          >
            <CardTile
              assetIndex={card.asset}
              rarityIndex={card.rarity}
              serial={card.serial}
            />
            <p className="text-center text-xs text-foreground/60">
              {asset(card.asset).name} · {rarity(card.rarity).leverage}x ·{" "}
              {card.origin === 0 ? "Starter" : "Reward"}
            </p>
            <a
              href={addressUrl(card.mint)}
              target="_blank"
              rel="noreferrer"
              className="text-xs text-violet-300 underline"
            >
              View mint
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
