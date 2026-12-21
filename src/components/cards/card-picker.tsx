"use client";

import { useEffect, useRef, useState } from "react";
import type { OwnedCard } from "@/chain/client";
import { RULES, asset, rarity } from "@/lib/rules";
import { CardImage } from "./card-image";
import { TiltCard } from "./tilt-card";

/**
 * Choose exactly three cards for a loadout. Picked cards fly from the grid into
 * three card-shaped slots above it and flip face-up as they land; order of picking
 * is the loadout order. The motion is decorative and skipped when reduced.
 */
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
  const slots = useRef<(HTMLDivElement | null)[]>([]);
  const timer = useRef<number | null>(null);
  const [landing, setLanding] = useState<{
    readonly mint: string;
    readonly slot: number;
  } | null>(null);
  const full = selected.length >= RULES.loadoutSize;

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    [],
  );

  /** Sends a ghost of the clicked card to the slot, then flips the real one in. */
  const flyToSlot = (
    mint: string,
    slotIndex: number,
    source: Element | null,
  ) => {
    const target = slots.current[slotIndex];
    const image = source?.querySelector("img");
    if (!target || !image) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const from = image.getBoundingClientRect();
    const to = target.getBoundingClientRect();
    if (from.width === 0 || to.width === 0) return;
    if (
      typeof image.cloneNode !== "function" ||
      !("animate" in Element.prototype)
    )
      return;
    setLanding({ mint, slot: slotIndex });
    const ghost = image.cloneNode(true) as HTMLImageElement;
    Object.assign(ghost.style, {
      position: "fixed",
      left: `${from.left}px`,
      top: `${from.top}px`,
      width: `${from.width}px`,
      height: `${from.height}px`,
      margin: "0",
      zIndex: "60",
      pointerEvents: "none",
      borderRadius: "10px",
      boxShadow: "0 18px 40px -12px rgb(24 22 19 / 0.5)",
    });
    ghost.setAttribute("aria-hidden", "true");
    document.body.append(ghost);
    const dx = to.left + to.width / 2 - (from.left + from.width / 2);
    const dy = to.top + to.height / 2 - (from.top + from.height / 2);
    const scale = to.width / from.width;
    const animation = ghost.animate(
      [
        { transform: "translate(0, 0) scale(1) rotate(0deg)" },
        {
          transform: `translate(${dx * 0.55}px, ${dy * 0.3 - 30}px) scale(${((1 + scale) / 2) * 0.92}) rotate(-7deg)`,
          offset: 0.55,
        },
        {
          transform: `translate(${dx}px, ${dy}px) scale(${scale}) rotate(0deg)`,
          opacity: 0.94,
        },
      ],
      {
        duration: 340,
        easing: "cubic-bezier(0.23, 1, 0.32, 1)",
        fill: "forwards",
      },
    );
    const finish = () => {
      ghost.remove();
      setLanding((current) =>
        current?.mint === mint && current.slot === slotIndex ? null : current,
      );
    };
    animation.addEventListener("finish", finish);
    animation.addEventListener("cancel", finish);
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(finish, 520);
  };

  const toggle = (mint: string, source: Element | null = null) => {
    if (selected.includes(mint)) {
      onChange(selected.filter((m) => m !== mint));
      return;
    }
    if (selected.length >= RULES.loadoutSize) return;
    const slotIndex = selected.length;
    onChange([...selected, mint]);
    flyToSlot(mint, slotIndex, source);
  };

  return (
    <fieldset className="min-w-0">
      <legend className="sr-only">{legend}</legend>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
        <div className="flex flex-col gap-1">
          <p className="caps" aria-hidden>
            {legend}
          </p>
          <p className="text-sm text-ink-2">
            Pick {RULES.loadoutSize}. The order is the round order.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex gap-1.5">
            {Array.from({ length: RULES.loadoutSize }, (_, i) => {
              const mint = selected[i];
              const card = mint
                ? cards.find((c) => c.mint.toBase58() === mint)
                : undefined;
              const flying = landing?.slot === i && landing.mint === mint;
              return (
                <div
                  key={i}
                  ref={(el) => {
                    slots.current[i] = el;
                  }}
                  className={`relative aspect-[5/7] w-14 rounded-card sm:w-16 ${
                    card && !flying
                      ? "bg-paper shadow-card ring-1 ring-ink"
                      : "border border-dashed border-line-strong bg-sunken"
                  }`}
                >
                  {card && !flying ? (
                    <div
                      key={mint}
                      className="absolute inset-0 overflow-hidden rounded-card motion-safe:animate-card-flip-in"
                    >
                      <CardImage
                        assetIndex={card.asset}
                        rarityIndex={card.rarity}
                        width={80}
                        decorative
                        className="size-full rounded-card"
                      />
                    </div>
                  ) : (
                    <span
                      aria-hidden
                      className="figure absolute inset-0 grid place-items-center text-sm text-ink-3"
                    >
                      {i + 1}
                    </span>
                  )}
                  {card && !flying && (
                    <span
                      aria-hidden
                      className="figure absolute -top-1.5 -left-1.5 z-10 grid size-5 place-items-center rounded-full bg-ink text-[0.625rem] font-semibold text-ground"
                    >
                      {i + 1}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
          <span
            className={`figure text-sm ${full ? "text-ink" : "text-ink-3"}`}
            aria-hidden
          >
            {selected.length}/{RULES.loadoutSize} picked
          </span>
        </div>
      </div>

      <ul className="grid grid-cols-3 gap-x-4 gap-y-6 px-2 sm:grid-cols-4 sm:gap-x-5 md:grid-cols-5 lg:grid-cols-6">
        {cards.map((card) => {
          const mint = card.mint.toBase58();
          const order = selected.indexOf(mint);
          const picked = order >= 0;
          const blocked = !picked && full;
          const a = asset(card.asset);
          const r = rarity(card.rarity);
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
                  onChange={(event) =>
                    toggle(mint, event.currentTarget.closest("label"))
                  }
                  aria-label={`${a.symbol} ${r.name} No. ${card.serial}`}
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
                    className={`pointer-events-none absolute -inset-1.5 z-10 rounded-[14px] border-2 transition-colors duration-150 ${
                      picked ? "border-ink" : "border-transparent"
                    }`}
                  />
                  {picked && (
                    <span
                      aria-hidden
                      className="figure absolute -top-2.5 -left-2.5 z-20 grid size-6 place-items-center rounded-full bg-ink text-xs font-semibold text-ground shadow-card"
                    >
                      {order + 1}
                    </span>
                  )}
                  <TiltCard>
                    <CardImage
                      assetIndex={card.asset}
                      rarityIndex={card.rarity}
                      width={140}
                      decorative
                      className="w-full rounded-card shadow-card"
                    />
                  </TiltCard>
                </div>
                <span className="mt-2.5 flex items-baseline justify-between gap-2 text-xs">
                  <span
                    className="font-semibold tracking-[0.06em]"
                    style={{ color: a.ink }}
                    aria-hidden
                  >
                    {a.symbol}
                  </span>
                  <span className="figure text-ink-3">
                    No. {card.serial.toString().padStart(4, "0")}
                  </span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}
