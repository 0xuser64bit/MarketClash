"use client";

import type { MatchView } from "@/chain/client";
import { addressUrl, txUrl } from "@/chain/explorer";
import { PROGRAM_ID } from "@/chain/program";
import type { ActivityEntry } from "@/components/hooks/use-activity";
import { formatSol, shortKey } from "@/lib/format";

/** Median of the rollup round trips this page measured, or null before the first. */
export function medianRollupMs(
  entries: readonly ActivityEntry[],
): number | null {
  const times = entries
    .filter((e) => e.ok && e.validator)
    .map((e) => e.ms)
    .sort((a, b) => a - b);
  return times.length ? (times[Math.floor(times.length / 2)] ?? null) : null;
}

/**
 * Where the match lives and every transaction this browser sent, each with its time
 * and an explorer link: the evidence that the match is played onchain, as two
 * receipts on a wide desk.
 */
export function ProofPanel({
  match,
  onEr,
  validatorLabel,
  validatorRpc,
  entries,
}: {
  match: MatchView;
  onEr: boolean;
  validatorLabel: string;
  validatorRpc: Parameters<typeof addressUrl>[1];
  entries: readonly ActivityEntry[];
}) {
  const median = medianRollupMs(entries);
  const links = [
    {
      label: "Match account on Solana",
      href: addressUrl(match.address),
      key: match.address.toBase58(),
    },
    ...(onEr || match.delegatedAt > 0
      ? [
          {
            label: "Live state on the rollup",
            href: addressUrl(match.address, validatorRpc),
            key: match.address.toBase58(),
          },
        ]
      : []),
    {
      label: "market_clash program",
      href: addressUrl(PROGRAM_ID),
      key: PROGRAM_ID.toBase58(),
    },
  ];
  return (
    <section
      aria-label="Onchain proof details"
      className="grid gap-6 text-sm lg:grid-cols-[minmax(0,0.88fr)_minmax(0,1.12fr)] lg:items-start"
    >
      <div className="flex flex-col gap-5 rounded-sm border border-line-strong bg-ground p-5 shadow-card">
        <p className="flex items-center gap-2 text-ink-2">
          <span
            aria-hidden
            className={`size-1.5 shrink-0 rounded-full ${onEr ? "bg-gain" : "bg-ink-3"}`}
          />
          {onEr
            ? `Live on the MagicBlock Ephemeral Rollup (${validatorLabel}).`
            : match.status === "open"
              ? "On Solana devnet, waiting for an opponent."
              : "On Solana devnet."}
        </p>

        <dl className="grid grid-cols-2 gap-px border-y border-line bg-line">
          {(
            [
              ["Stake", formatSol(match.stakeLamports)],
              ["Window", `${match.windowSecs} s`],
              ["Match", `No. ${match.matchId.toString()}`],
              ["Rollup tx, median", median === null ? "—" : `${median} ms`],
            ] as const
          ).map(([label, value]) => (
            <div
              key={label}
              className="flex flex-col gap-1 bg-ground py-3.5 pl-3 odd:pl-0"
            >
              <dt className="caps">{label}</dt>
              <dd className="figure text-ink">{value}</dd>
            </div>
          ))}
        </dl>

        <ul className="flex flex-col">
          {links.map((link) => (
            <li
              key={link.label}
              className="border-b border-line last:border-b-0"
            >
              <a
                href={link.href}
                target="_blank"
                rel="noreferrer"
                className="group flex items-baseline justify-between gap-3 py-3 no-underline"
              >
                <span className="text-ink-2 group-hover:text-ink group-hover:underline">
                  {link.label}
                </span>
                <span className="figure shrink-0 text-xs text-ink-3">
                  {shortKey(link.key)} ↗
                </span>
              </a>
            </li>
          ))}
        </ul>
      </div>

      <div className="flex flex-col gap-4 rounded-sm border border-line bg-raised p-5">
        <header className="flex items-baseline justify-between gap-3 border-b border-line pb-3">
          <div>
            <p className="caps">This browser</p>
            <h2 className="font-serif text-2xl leading-tight">Transactions</h2>
          </div>
          <span className="figure text-xs text-ink-3" aria-live="polite">
            {entries.length}
          </span>
        </header>
        {entries.length === 0 ? (
          <p className="py-6 text-sm leading-relaxed text-ink-3">
            Nothing sent from this browser yet. Moves and settlements will land
            here with their time and explorer link.
          </p>
        ) : (
          <ol>
            {entries.map((e) => (
              <li
                key={e.id}
                className="grid grid-cols-[minmax(0,1fr)_auto_2.5rem] items-baseline gap-3 border-b border-line py-3 last:border-b-0"
              >
                <span className={`truncate ${e.ok ? "text-ink" : "text-loss"}`}>
                  {e.label}
                  {!e.ok && " · failed"}
                </span>
                <span className="figure text-xs whitespace-nowrap text-ink-3">
                  {e.validator ? "Rollup" : "Solana"} {e.ms} ms
                </span>
                {e.signature ? (
                  <a
                    className="figure text-right text-xs text-ink-2 hover:text-ink"
                    href={txUrl(e.signature, e.validator)}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`${e.label} on the explorer`}
                  >
                    tx ↗
                  </a>
                ) : (
                  <span />
                )}
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}
