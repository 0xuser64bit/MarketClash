"use client";

import { usePrices } from "@/components/hooks/use-match";
import { Sparkline } from "@/components/ui/sparkline";
import { seriesChangeBp } from "@/lib/format";
import { ASSETS, displayPrice, formatPrice } from "@/lib/rules";

const WINDOW_SECS = 30;

/**
 * The tape: prices straight from the MagicBlock oracle accounts on an Ephemeral Rollup,
 * read every second, with the last thirty seconds drawn as a line.
 */
export function LiveTicker() {
  const { latest, history } = usePrices(null, WINDOW_SECS);
  return (
    <ul
      aria-label="Live oracle prices"
      className="grid grid-cols-2 gap-px bg-line sm:grid-cols-3 lg:grid-cols-6"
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
          <li key={a.symbol} className="flex flex-col gap-2 bg-ground p-4">
            <p className="flex items-baseline justify-between gap-2">
              <span
                className="text-xs font-semibold tracking-[0.08em]"
                style={{ color: a.color }}
              >
                {a.symbol}
              </span>
              <span className="truncate text-xs text-ink-3">{a.name}</span>
            </p>
            <p className="figure text-lg text-ink">
              {feed ? formatPrice(displayPrice(feed.price, a.exponent)) : "—"}
            </p>
            <div className="flex items-end justify-between gap-2">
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
                width={64}
                height={18}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
