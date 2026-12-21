"use client";

import type { OwnedCard } from "@/chain/client";
import { RULES, asset, rarity } from "@/lib/rules";
import { CardImage } from "./card-image";
import { TiltCard } from "./tilt-card";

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
  const full = selected.length >= RULES.loadoutSize;
  return (
    <fieldset className="min-w-0">
      <legend className="caps mb-3 flex w-full items-baseline justify-between gap-3">
        <span>{legend}</span>
        <span className={`figure ${full ? "text-ink" : "text-ink-3"}`}>
          {selected.length}/{RULES.loadoutSize} picked
        </span>
      </legend>
      <ul className="grid grid-cols-3 gap-x-4 gap-y-5 px-1.5 sm:grid-cols-4 lg:grid-cols-5">
        {cards.map((card) => {
          const mint = card.mint.toBase58();
          const order = selected.indexOf(mint);
          const picked = order >= 0;
          const blocked = !picked && full;
          return (
            <li key={mint}>
              <label
                className={`group relative block cursor-pointer rounded-card transition-[translate,opacity] duration-150 ease-out ${
                  picked ? "-translate-y-1.5" : "hover:-translate-y-0.5"
                } ${blocked ? "cursor-not-allowed opacity-40 hover:translate-y-0" : ""} has-focus-visible:outline-2 has-focus-visible:outline-offset-4 has-focus-visible:outline-ink`}
              >
                <input
                  type="checkbox"
                  className="sr-only"
                  checked={picked}
                  disabled={blocked}
                  onChange={() => toggle(mint)}
                  aria-label={`${asset(card.asset).symbol} ${rarity(card.rarity).name} No. ${card.serial}`}
                  aria-describedby={picked ? `${mint}-order` : undefined}
                />
                {picked && (
                  <span id={`${mint}-order`} className="sr-only">
                    Pick {order + 1} of {RULES.loadoutSize}
                  </span>
                )}
                <div className="relative">
                  <span
                    aria-hidden
                    className={`pointer-events-none absolute -inset-1.5 z-10 rounded-[14px] border-2 transition-colors ${
                      picked ? "border-ink" : "border-transparent"
                    }`}
                  />
                  {picked && (
                    <span
                      aria-hidden
                      className="figure absolute -top-2.5 -left-2.5 z-20 grid size-6 place-items-center rounded-full bg-ink text-xs font-semibold text-ground"
                    >
                      {order + 1}
                    </span>
                  )}
                  <TiltCard>
                    <CardImage
                      assetIndex={card.asset}
                      rarityIndex={card.rarity}
                      width={108}
                      decorative
                      className="w-full rounded-card shadow-card"
                    />
                  </TiltCard>
                </div>
                <span className="figure mt-2.5 block text-xs text-ink-3">
                  No. {card.serial.toString().padStart(4, "0")}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}
