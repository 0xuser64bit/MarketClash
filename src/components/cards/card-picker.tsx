"use client";

import type { OwnedCard } from "@/chain/client";
import { RULES, asset, rarity } from "@/lib/rules";
import { CardTile } from "./card-tile";

/** Choose exactly three cards for a loadout. Order of picking is the loadout order. */
export function CardPicker({
  cards,
  selected,
  onChange,
  legend = "Your loadout",
}: {
  cards: readonly OwnedCard[];
  selected: readonly string[];
  onChange: (mints: string[]) => void;
  legend?: string;
}) {
  const toggle = (mint: string) => {
    if (selected.includes(mint)) onChange(selected.filter((m) => m !== mint));
    else if (selected.length < RULES.loadoutSize) onChange([...selected, mint]);
  };
  return (
    <fieldset>
      <legend className="text-sm font-medium">
        {legend}{" "}
        <span className="text-foreground/50">
          ({selected.length}/{RULES.loadoutSize} picked)
        </span>
      </legend>
      <ul className="mt-2 grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6">
        {cards.map((card) => {
          const mint = card.mint.toBase58();
          const order = selected.indexOf(mint);
          const picked = order >= 0;
          const full = !picked && selected.length >= RULES.loadoutSize;
          return (
            <li key={mint}>
              <label
                className={`relative block cursor-pointer rounded-xl p-1 transition ${
                  picked
                    ? "bg-violet-500/25 ring-2 ring-violet-400"
                    : "hover:bg-white/5"
                } ${full ? "cursor-not-allowed opacity-50" : ""} has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-violet-400`}
              >
                <input
                  type="checkbox"
                  className="sr-only"
                  checked={picked}
                  disabled={full}
                  onChange={() => toggle(mint)}
                  aria-label={`${asset(card.asset).symbol} ${rarity(card.rarity).name} #${card.serial}`}
                />
                <CardTile
                  assetIndex={card.asset}
                  rarityIndex={card.rarity}
                  serial={card.serial}
                  size="sm"
                />
                {picked && (
                  <span className="absolute top-1 right-1 grid size-6 place-items-center rounded-full bg-violet-500 text-xs font-bold text-white">
                    {order + 1}
                  </span>
                )}
              </label>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}
