import { LAMPORTS_PER_SOL } from "@solana/web3.js";
import type { ProfileView } from "@/chain/client";
import { formatPnl } from "@/lib/rules";

/** The player's statement header: rating, record, PnL, cards and balance on hairlines. */
export function RecordStrip({
  profile,
  cards,
  balance,
}: {
  profile: ProfileView;
  /** Owned card count. */
  cards: number;
  /** Wallet balance in lamports; undefined until the first answer. */
  balance: number | undefined;
}) {
  return (
    <section aria-labelledby="record-title">
      <h2 id="record-title" className="sr-only">
        Your record
      </h2>
      <dl className="grid grid-cols-2 gap-px border-y border-line bg-line sm:grid-cols-5">
        {(
          [
            ["Rating", String(profile.rating), "text-ink"],
            [
              "Record",
              `${profile.wins}W ${profile.losses}L ${profile.draws}D`,
              "text-ink",
            ],
            [
              "Total PnL",
              formatPnl(profile.totalPnlCents),
              profile.totalPnlCents > 0
                ? "text-gain"
                : profile.totalPnlCents < 0
                  ? "text-loss"
                  : "text-ink",
            ],
            ["Cards", String(cards), "text-ink"],
            [
              "Balance",
              balance === undefined
                ? "…"
                : `${(balance / LAMPORTS_PER_SOL).toFixed(3)} SOL`,
              "text-ink",
            ],
          ] as const
        ).map(([label, value, tone]) => (
          <div
            key={label}
            className="flex flex-col gap-1 bg-ground py-4 pl-4 odd:pl-0 last:col-span-2 sm:odd:pl-4 sm:first:pl-0 sm:last:col-span-1"
          >
            <dt className="caps">{label}</dt>
            <dd className={`figure text-xl ${tone}`}>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
