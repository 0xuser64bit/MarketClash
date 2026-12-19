"use client";

import { useId } from "react";
import { CardImage } from "@/components/cards/card-image";
import { Button } from "@/components/ui/button";
import {
  DIRECTION_LONG,
  DIRECTION_SHORT,
  type Direction,
  asset,
  rarity,
} from "@/lib/rules";

export interface TicketCard {
  readonly asset: number;
  readonly rarity: number;
}

const SIDES = [
  {
    value: DIRECTION_LONG,
    mark: "▲",
    label: "Long",
    hint: "Wins if the price rises",
    checked: "has-checked:border-gain has-checked:bg-gain/10",
    text: "group-has-checked:text-gain",
  },
  {
    value: DIRECTION_SHORT,
    mark: "▼",
    label: "Short",
    hint: "Wins if the price falls",
    checked: "has-checked:border-loss has-checked:bg-loss/10",
    text: "group-has-checked:text-loss",
  },
] as const;

/** "SOL long at 20×": a move in the words the player chose it in. */
export function describeMove(card: TicketCard, direction: Direction): string {
  return `${asset(card.asset).symbol} ${direction === DIRECTION_LONG ? "long" : "short"} at ${rarity(card.rarity).leverage}×`;
}

/**
 * The move form for one round, written like an order ticket: a card from the loadout, a
 * side, and one button that restates the order before it is locked in.
 */
export function MoveTicket({
  round,
  rounds,
  cards,
  played,
  card,
  onCard,
  direction,
  onDirection,
  onLockIn,
  busy,
  secondsLeft,
}: {
  round: number;
  rounds: number;
  cards: readonly TicketCard[];
  played: ReadonlySet<number>;
  card: number | null;
  onCard: (index: number) => void;
  direction: Direction | null;
  onDirection: (direction: Direction) => void;
  onLockIn: () => void;
  busy: boolean;
  secondsLeft: number | null;
}) {
  const id = useId();
  const chosen = card === null ? undefined : cards[card];
  const order =
    chosen && direction !== null ? describeMove(chosen, direction) : null;
  return (
    <section aria-labelledby={`${id}-title`} className="flex flex-col gap-6">
      <header className="flex items-baseline justify-between gap-3 border-b border-line pb-3">
        <h2 id={`${id}-title`} className="font-serif text-2xl leading-tight">
          Round {round + 1} of {rounds}
        </h2>
        {secondsLeft !== null && (
          <p className="text-sm text-ink-3">
            <span className="figure text-ink">{secondsLeft} s</span> to commit
          </p>
        )}
      </header>

      <fieldset className="min-w-0">
        <legend className="caps mb-3">Card to play</legend>
        <div className="grid grid-cols-3 gap-3 px-1">
          {cards.map((c, i) => {
            const used = played.has(i);
            const picked = card === i;
            const a = asset(c.asset);
            const r = rarity(c.rarity);
            return (
              <label
                key={i}
                className={`relative block rounded-card transition-[translate,opacity] duration-150 ease-out has-focus-visible:outline-2 has-focus-visible:outline-offset-4 has-focus-visible:outline-paper ${
                  used
                    ? "cursor-not-allowed opacity-35"
                    : picked
                      ? "-translate-y-1 cursor-pointer"
                      : "cursor-pointer hover:-translate-y-0.5"
                }`}
              >
                <input
                  type="radio"
                  name={`${id}-card`}
                  className="sr-only"
                  disabled={used}
                  checked={picked}
                  onChange={() => onCard(i)}
                  aria-label={`${a.symbol} ${r.name}, ${r.leverage}×${used ? ", played" : ""}`}
                />
                <span className="relative block">
                  <span
                    aria-hidden
                    className={`pointer-events-none absolute -inset-1 z-10 rounded-[12px] border-2 transition-colors ${
                      picked ? "border-ink" : "border-transparent"
                    }`}
                  />
                  <CardImage
                    assetIndex={c.asset}
                    rarityIndex={c.rarity}
                    width={96}
                    decorative
                    className="w-full rounded-card shadow-card"
                  />
                </span>
                <span className="figure mt-2 block text-center text-xs text-ink-3">
                  {used ? "Played" : `${a.symbol} ${r.leverage}×`}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="min-w-0">
        <legend className="caps mb-3">Side</legend>
        <div className="grid grid-cols-2">
          {SIDES.map((side) => (
            <label
              key={side.value}
              className={`group relative -ml-px flex h-16 cursor-pointer flex-col items-center justify-center gap-0.5 border border-line-strong transition-colors select-none first:ml-0 first:rounded-l-sm last:rounded-r-sm hover:bg-raised has-checked:z-10 has-focus-visible:z-20 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-paper ${side.checked}`}
            >
              <input
                type="radio"
                name={`${id}-side`}
                className="sr-only"
                checked={direction === side.value}
                onChange={() => onDirection(side.value)}
                aria-label={side.label}
                aria-describedby={`${id}-${side.label}`}
              />
              <span className={`font-medium text-ink ${side.text}`}>
                <span aria-hidden>{side.mark} </span>
                {side.label}
              </span>
              <span id={`${id}-${side.label}`} className="text-xs text-ink-3">
                {side.hint}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="flex flex-col gap-3">
        <Button
          size="lg"
          className="w-full"
          onClick={onLockIn}
          disabled={order === null || busy}
        >
          {busy
            ? "Locking in…"
            : order
              ? `Lock in ${order}`
              : "Pick a card and a side"}
        </Button>
        <p className="text-xs leading-relaxed text-ink-3">
          Your move stays sealed by a hash commitment until the price window
          closes, then reveals itself. This match&apos;s session key signs it on
          the Ephemeral Rollup: no wallet pop-up, no fee.
        </p>
      </div>
    </section>
  );
}
