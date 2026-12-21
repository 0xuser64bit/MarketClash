"use client";

import { useId } from "react";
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
 * The move rail under the arena. The card is picked in the arena itself — the one
 * place to choose — so the rail only asks for the side and locks the order in,
 * restating it on the button as an order ticket would. The loadout is mirrored as
 * screen-reader radios so the canvas is never the only way to choose a card.
 */
export function MoveBar({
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
    <section
      aria-labelledby={`${id}-title`}
      className="flex flex-col gap-5 border-y border-line py-5"
    >
      <header className="flex items-baseline justify-between gap-3">
        <h2 id={`${id}-title`} className="font-serif text-2xl leading-tight">
          Round {round + 1} of {rounds}
        </h2>
        {secondsLeft !== null && (
          <p className="text-sm text-ink-3">
            <span className="figure text-ink">{secondsLeft} s</span> to commit
          </p>
        )}
      </header>

      {/* The arena cards are the picker; these radios mirror them for assistive
          technology, checked in step with the card chosen on the canvas. */}
      <fieldset className="sr-only">
        <legend>Card to play</legend>
        {cards.map((c, i) => {
          const used = played.has(i);
          const a = asset(c.asset);
          const r = rarity(c.rarity);
          return (
            <label key={i}>
              <input
                type="radio"
                name={`${id}-card`}
                disabled={used}
                checked={card === i}
                onChange={() => onCard(i)}
                aria-label={`${a.symbol} ${r.name}, ${r.leverage}×${used ? ", played" : ""}`}
              />
            </label>
          );
        })}
      </fieldset>

      <div className="grid items-end gap-4 sm:grid-cols-[minmax(0,1fr)_auto]">
        <fieldset className="min-w-0">
          <legend className="caps mb-2">
            {chosen
              ? `${asset(chosen.asset).symbol} ${rarity(chosen.rarity).leverage}× · call the side`
              : "Pick a card in the arena, then the side"}
          </legend>
          <div className="grid grid-cols-2">
            {SIDES.map((side) => (
              <label
                key={side.value}
                className={`group relative -ml-px flex h-16 cursor-pointer flex-col items-center justify-center gap-0.5 border border-line-strong transition-colors select-none first:ml-0 first:rounded-l-sm last:rounded-r-sm hover:bg-raised has-checked:z-10 has-focus-visible:z-20 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink ${side.checked}`}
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
        <Button
          size="lg"
          className="w-full sm:w-72"
          onClick={onLockIn}
          disabled={order === null || busy}
        >
          {busy
            ? "Locking in…"
            : order
              ? `Lock in ${order}`
              : "Pick a card and a side"}
        </Button>
      </div>
      <p className="text-xs leading-relaxed text-ink-3">
        Your move stays sealed by a hash commitment until the price window
        closes, then reveals itself. This match’s session key signs it on the
        Ephemeral Rollup: no wallet pop-up, no fee.
      </p>
    </section>
  );
}
