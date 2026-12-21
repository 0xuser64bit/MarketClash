"use client";

import { useEffect, useRef, useState } from "react";
import { CardImage } from "@/components/cards/card-image";
import { Button } from "@/components/ui/button";
import { Mark } from "@/components/site/wordmark";
import {
  DIRECTION_LONG,
  DIRECTION_SHORT,
  type Direction,
  RULES,
  asset,
  displayPrice,
  formatPnl,
  formatPrice,
  marketEvent,
  movePpm,
  positionPnlCents,
  rarity,
} from "@/lib/rules";
import styles from "./round-demo.module.css";

/** Three worked positions on the real scoring rules, one per asset. */
export const DEMO_POSITIONS = [
  {
    asset: 0,
    rarity: 2,
    start: 18_240_000_000n,
    end: 18_316_608_000n,
    event: 1,
    hash: "9f3a…c21e",
  },
  {
    asset: 1,
    rarity: 0,
    start: 10_412_500_000_000n,
    end: 10_456_232_500_000n,
    event: 0,
    hash: "51be…7a04",
  },
  {
    asset: 2,
    rarity: 1,
    start: 310_000_000_000n,
    end: 306_590_000_000n,
    event: 2,
    hash: "c807…41dd",
  },
] as const;

type Phase = "pick" | "commit" | "window" | "reveal" | "done";

const COMMIT_MS = 800;
const WINDOW_MS = 1600;
const REVEAL_MS = 900;

const pctText = (start: bigint, end: bigint): string => {
  const ppm = movePpm(start, end) ?? 0n;
  return `${ppm >= 0n ? "+" : "−"}${(Math.abs(Number(ppm)) / 10_000).toFixed(2)}%`;
};

const priceText = (raw: bigint, exponent: number): string =>
  formatPrice(displayPrice(raw, exponent));

/** A deterministic walking line ending at the move's direction, in a 0..100 box. */
function chartPoints(start: bigint, end: bigint): string {
  const pct = Number(movePpm(start, end) ?? 0n) / 10_000;
  const scale = Math.max(-1.1, Math.min(1.1, pct));
  const target = 50 - (scale / 1.1) * 34;
  const wiggle = [0, 5, -4, 3, -5, 2, -3, 4, -2, 0];
  return wiggle
    .map((w, i) => {
      const t = i / (wiggle.length - 1);
      const x = t * 100;
      const y =
        50 +
        (target - 50) * t +
        w * (i === 0 || i === wiggle.length - 1 ? 0 : 1);
      return `${i === 0 ? "M" : "L"}${x.toFixed(2)} ${y.toFixed(2)}`;
    })
    .join(" ");
}

const STEPS = ["Commit", "Window", "Reveal"] as const;

/**
 * One worked round on the real rules: pick a card, call long or short, lock it in and
 * watch the commit seal, the price line move, and the card flip back stamped with the
 * score. Everything is computed through `positionPnlCents`, so the demo cannot drift
 * from the program's math.
 */
export function RoundDemo() {
  const [cardIndex, setCardIndex] = useState(0);
  const [direction, setDirection] = useState<Direction>(DIRECTION_LONG);
  const [phase, setPhase] = useState<Phase>("pick");
  const [run, setRun] = useState(0);
  const timers = useRef<number[]>([]);

  const position = DEMO_POSITIONS[cardIndex] ?? DEMO_POSITIONS[0];
  const a = asset(position.asset);
  const r = rarity(position.rarity);
  const event = marketEvent(position.event);
  const result = positionPnlCents(
    direction,
    position.start,
    position.end,
    position.rarity,
    position.event,
  );
  const running =
    phase === "commit" || phase === "window" || phase === "reveal";
  const sealed = phase === "commit" || phase === "window";
  const shown = phase === "window" || phase === "reveal" || phase === "done";
  const scored = phase === "reveal" || phase === "done";

  const clearTimers = () => {
    for (const timer of timers.current) window.clearTimeout(timer);
    timers.current = [];
  };

  useEffect(() => clearTimers, []);

  const reset = () => {
    clearTimers();
    setPhase("pick");
  };

  const lockIn = () => {
    if (running) return;
    clearTimers();
    setRun((n) => n + 1);
    const reduce =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      setPhase("done");
      return;
    }
    setPhase("commit");
    timers.current.push(
      window.setTimeout(() => setPhase("window"), COMMIT_MS),
      window.setTimeout(() => setPhase("reveal"), COMMIT_MS + WINDOW_MS),
      window.setTimeout(
        () => setPhase("done"),
        COMMIT_MS + WINDOW_MS + REVEAL_MS,
      ),
    );
  };

  const chooseCard = (index: number) => {
    if (running) return;
    clearTimers();
    setCardIndex(index);
    setPhase("pick");
  };

  const chooseDirection = (value: Direction) => {
    if (running) return;
    clearTimers();
    setDirection(value);
    setPhase("pick");
  };

  const step =
    phase === "pick" || phase === "commit" ? 0 : phase === "window" ? 1 : 2;
  const phaseLabel: Record<Phase, string> = {
    pick: "Ready to commit",
    commit: "Move sealed",
    window: "Price window open",
    reveal: "Revealed",
    done: "Scored onchain",
  };

  return (
    <div className="grid overflow-hidden rounded-sm border border-line-strong bg-ground lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)]">
      <div className="flex flex-col gap-7 p-6 sm:p-8">
        <fieldset className="min-w-0" disabled={running}>
          <legend className="caps mb-3">Pick a card</legend>
          <div className="grid grid-cols-3 gap-3 sm:gap-4">
            {DEMO_POSITIONS.map((p, i) => {
              const pa = asset(p.asset);
              const pr = rarity(p.rarity);
              const active = i === cardIndex;
              return (
                <button
                  key={pa.symbol}
                  type="button"
                  aria-pressed={active}
                  aria-label={`${pa.symbol} ${pr.name}, ${pr.leverage}× leverage`}
                  onClick={() => chooseCard(i)}
                  className={`group relative rounded-card p-1 text-left transition-[translate,opacity] duration-200 ease-out ${
                    active
                      ? "-translate-y-1.5"
                      : running
                        ? "opacity-55"
                        : "hover:-translate-y-1 motion-reduce:hover:translate-y-0"
                  }`}
                >
                  <span
                    aria-hidden
                    className={`pointer-events-none absolute inset-0 rounded-[14px] border-2 transition-colors duration-200 ${
                      active ? "border-ink" : "border-transparent"
                    }`}
                  />
                  <CardImage
                    assetIndex={p.asset}
                    rarityIndex={p.rarity}
                    width={140}
                    decorative
                    className="w-full rounded-card shadow-card"
                  />
                  <span className="mt-2 block text-center text-xs text-ink-3">
                    {pa.symbol} ·{" "}
                    <span className="figure text-ink-2">{pr.leverage}×</span>
                  </span>
                </button>
              );
            })}
          </div>
        </fieldset>

        <fieldset className="min-w-0" disabled={running}>
          <legend className="caps mb-3">Call the side</legend>
          <div className="grid grid-cols-2 gap-2.5">
            {(
              [
                {
                  value: DIRECTION_LONG,
                  label: "Long",
                  mark: "▲",
                  hint: "Wins if it rises",
                  tone: "gain",
                },
                {
                  value: DIRECTION_SHORT,
                  label: "Short",
                  mark: "▼",
                  hint: "Wins if it falls",
                  tone: "loss",
                },
              ] as const
            ).map((side) => {
              const active = direction === side.value;
              return (
                <button
                  key={side.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => chooseDirection(side.value)}
                  className={`flex flex-col items-start gap-0.5 rounded-sm border px-4 py-3 text-left transition-[border-color,background-color,color,transform] duration-150 ease-out active:scale-[0.98] disabled:active:scale-100 ${
                    active
                      ? side.tone === "gain"
                        ? "border-gain bg-gain/8 text-gain"
                        : "border-loss bg-loss/8 text-loss"
                      : `border-line-strong text-ink-2 ${
                          running
                            ? "opacity-55"
                            : "hover:border-ink-3 hover:text-ink"
                        }`
                  }`}
                >
                  <span className="font-medium">
                    <span aria-hidden>{side.mark} </span>
                    {side.label}
                  </span>
                  <span className="text-xs text-ink-3">{side.hint}</span>
                </button>
              );
            })}
          </div>
        </fieldset>

        <div className="mt-auto flex flex-col gap-3 border-t border-line pt-6">
          <div className="flex flex-wrap items-center gap-3">
            <Button
              size="lg"
              onClick={lockIn}
              disabled={running}
              className="min-w-40"
            >
              {phase === "pick"
                ? `Lock in ${a.symbol} ${direction === DIRECTION_LONG ? "long" : "short"}`
                : phase === "done"
                  ? "Run it again"
                  : "Locked in…"}
            </Button>
            {scored && (
              <Button
                variant="quiet"
                size="lg"
                onClick={reset}
                className="hidden sm:inline-flex"
              >
                Change the call
              </Button>
            )}
          </div>
          <p className="text-xs leading-relaxed text-ink-3">
            Best of {RULES.rounds}. Three cards each, one played per round.
          </p>
        </div>
      </div>

      <div className={styles.terminal} data-phase={phase}>
        <div className={styles.terminalTop}>
          <p className={styles.terminalLabel}>Round 1 of {RULES.rounds}</p>
          <ol className={styles.steps} aria-label="Round phases">
            {STEPS.map((label, i) => (
              <li
                key={label}
                aria-current={i === step ? "step" : undefined}
                className={`${styles.step} ${
                  i < step ? styles.stepDone : i === step ? styles.stepNow : ""
                }`}
              >
                <span aria-hidden className={styles.stepMark} />
                {label}
              </li>
            ))}
          </ol>
        </div>

        <div className={styles.arena}>
          <svg
            aria-hidden
            className={styles.chart}
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
          >
            <g className={styles.chartGrid}>
              <line x1="0" y1="20" x2="100" y2="20" />
              <line x1="0" y1="50" x2="100" y2="50" />
              <line x1="0" y1="80" x2="100" y2="80" />
              <line x1="25" y1="0" x2="25" y2="100" />
              <line x1="50" y1="0" x2="50" y2="100" />
              <line x1="75" y1="0" x2="75" y2="100" />
            </g>
            <line
              className={styles.chartBase}
              x1="0"
              y1="50"
              x2="100"
              y2="50"
            />
            {shown && (
              <path
                key={`${run}-${cardIndex}`}
                pathLength={1}
                className={styles.chartLine}
                style={{ stroke: a.color }}
                d={chartPoints(position.start, position.end)}
              />
            )}
          </svg>

          <span aria-hidden className={styles.watermark}>
            {a.symbol}
          </span>
          <div className={styles.cardStage}>
            <div
              className={`${styles.cardWrap} ${
                scored ? styles.cardSlam : ""
              } ${phase === "commit" || phase === "window" ? styles.cardSealed : ""}`}
            >
              <div
                className={`${styles.flipper} ${sealed ? styles.flipped : ""}`}
                key={`${run}-${cardIndex}`}
              >
                <div className={styles.faceFront}>
                  <CardImage
                    assetIndex={position.asset}
                    rarityIndex={position.rarity}
                    width={220}
                    decorative
                    className="w-full rounded-card"
                  />
                  {scored && (
                    <span
                      aria-hidden
                      className={`${styles.stamp} ${
                        direction === DIRECTION_LONG
                          ? styles.stampGain
                          : styles.stampLoss
                      }`}
                    >
                      {direction === DIRECTION_LONG ? "LONG" : "SHORT"}
                      <small>{r.leverage}×</small>
                    </span>
                  )}
                </div>
                <div aria-hidden className={styles.faceBack}>
                  <span className={styles.backRule} />
                  <Mark className="size-12 text-gold-bright/85" />
                  <span className={styles.backLabel}>Sealed</span>
                </div>
              </div>
              {phase === "reveal" && (
                <span aria-hidden className={styles.burst} />
              )}
              {phase === "window" && (
                <span aria-hidden className={styles.orbit} />
              )}
            </div>
          </div>

          {phase === "commit" && (
            <p className={styles.hash} aria-live="polite">
              sha256 <span>{position.hash}</span>
            </p>
          )}
          {phase === "pick" && (
            <p className={styles.hash}>Lock it in to seal your move.</p>
          )}
        </div>

        <div className={styles.readout}>
          <div className={styles.readoutCell}>
            <p className={styles.terminalLabel}>Market event</p>
            {shown ? (
              <p className={`${styles.eventName} ${styles.eventShown}`}>
                {event.name}
                <span className={styles.eventEffect}>{event.effect}</span>
              </p>
            ) : (
              <p className={`${styles.eventName} ${styles.eventPending}`}>
                <span aria-hidden>—</span>
                <span className="sr-only">Rolled when the window opens</span>
              </p>
            )}
          </div>
          <div className={styles.readoutCell}>
            <p className={styles.terminalLabel}>{a.symbol} price</p>
            <p className={styles.move}>
              {shown
                ? pctText(position.start, position.end)
                : priceText(position.start, a.exponent)}
            </p>
          </div>
          <div className={`${styles.readoutCell} ${styles.pnlCell}`}>
            <p className={styles.terminalLabel}>PnL</p>
            <p
              aria-live="polite"
              className={`${styles.pnl} ${
                scored
                  ? result > 0
                    ? styles.pnlGain
                    : result < 0
                      ? styles.pnlLoss
                      : ""
                  : styles.pnlPending
              }`}
            >
              {scored ? formatPnl(result) : running ? "…" : "—"}
            </p>
          </div>
        </div>

        <p className="sr-only" role="status" aria-live="polite">
          {phaseLabel[phase]}
          {shown
            ? ` ${a.symbol} moved ${pctText(position.start, position.end)}`
            : ""}
        </p>
      </div>
    </div>
  );
}
