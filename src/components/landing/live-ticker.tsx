"use client";

import { usePrices } from "@/components/hooks/use-match";
import { Sparkline } from "@/components/ui/sparkline";
import { ASSETS, displayPrice, formatPrice } from "@/lib/rules";
import { seriesChangeBp } from "@/lib/format";

const WINDOW_SECS = 30;

/**
 * The tape under the hero: prices straight from MagicBlock's oracle accounts read
 * every second, each with its last thirty seconds drawn as a line. The numbers are
 * the loud part; the labels stay quiet.
 */
export function LiveTicker() {
  const { latest, history } = usePrices(null, WINDOW_SECS);
  return (
    <section
      aria-labelledby="tape-title"
      className="border-b border-line bg-ground"
    >
      <div className="shell flex items-baseline justify-between gap-4 pt-4 pb-2.5">
        <h2 id="tape-title" className="caps flex items-center gap-2">
          <span
            aria-hidden
            className="size-1.5 rounded-full bg-gain motion-safe:animate-pulse"
          />
          Live tape
        </h2>
        <p className="caps hidden sm:block">
          Pyth Lazer via MagicBlock · updated every second
        </p>
      </div>
      <div className="shell pb-6">
        <ul
          aria-label="Live oracle prices"
          className="grid grid-cols-2 gap-px overflow-hidden rounded-sm border border-line bg-line sm:grid-cols-3 lg:grid-cols-6"
        >
          {ASSETS.map((a) => {
            const feed = latest[a.index];
            const series = (history[a.index] ?? []).map((p) => p.price);
            const change = seriesChangeBp(series);
            const tone =
              change === null || change === 0
                ? "text-ink-3"
                : change > 0
                  ? "text-gain"
                  : "text-loss";
            return (
              <li
                key={a.symbol}
                className="flex flex-col gap-2 bg-ground p-4 transition-colors duration-200 ease-out hover:bg-raised"
              >
                <p className="flex items-baseline justify-between gap-2">
                  <span
                    className="text-xs font-semibold tracking-[0.08em]"
                    style={{ color: a.ink }}
                  >
                    {a.symbol}
                  </span>
                  <span className="truncate text-xs text-ink-3">{a.name}</span>
                </p>
                <p className="figure text-xl leading-none text-ink">
                  {feed
                    ? formatPrice(displayPrice(feed.price, a.exponent))
                    : "—"}
                </p>
                <div className="flex h-6 items-end justify-between gap-2">
                  <p className={`figure text-xs whitespace-nowrap ${tone}`}>
                    {change === null ? (
                      <span className="text-ink-3">reading…</span>
                    ) : (
                      <>
                        {change > 0 ? "▲" : change < 0 ? "▼" : "■"}{" "}
                        {Math.abs(change).toFixed(1)} bp
                      </>
                    )}
                  </p>
                  <Sparkline
                    points={series.map(Number)}
                    color={a.color}
                    width={74}
                    height={22}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
