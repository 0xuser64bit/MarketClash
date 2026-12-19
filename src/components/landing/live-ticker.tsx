"use client";

import { usePrices } from "@/components/hooks/use-match";
import { ASSETS, displayPrice, formatPrice } from "@/lib/rules";

/** Prices straight from the MagicBlock oracle accounts on an Ephemeral Rollup, every second. */
export function LiveTicker() {
  const { latest, history } = usePrices(null, 30);
  return (
    <ul
      aria-label="Live oracle prices"
      className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6"
    >
      {ASSETS.map((a) => {
        const feed = latest[a.index];
        const series = history[a.index] ?? [];
        const first = series[0]?.price;
        const last = series[series.length - 1]?.price;
        const changeBp =
          first && last && first > 0n
            ? Number(((last - first) * 1_000_000n) / first) / 100
            : null;
        return (
          <li
            key={a.symbol}
            className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3"
          >
            <p className="text-xs font-semibold" style={{ color: a.color }}>
              {a.symbol}
            </p>
            <p className="mt-1 font-mono text-base tabular-nums">
              {feed ? formatPrice(displayPrice(feed.price, a.exponent)) : "—"}
            </p>
            <p
              className={`text-xs tabular-nums ${changeBp === null || changeBp === 0 ? "text-foreground/40" : changeBp > 0 ? "text-emerald-300" : "text-rose-300"}`}
            >
              {changeBp === null
                ? "live"
                : `${changeBp >= 0 ? "+" : ""}${changeBp.toFixed(1)} bp / 30s`}
            </p>
          </li>
        );
      })}
    </ul>
  );
}
