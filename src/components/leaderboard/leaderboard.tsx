"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import Link from "next/link";
import type { ProfileView } from "@/chain/client";
import { useProfiles } from "@/components/hooks/use-chain";
import { Button, buttonClass } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { env } from "@/env";
import { shortKey } from "@/lib/format";
import { formatPnl } from "@/lib/rules";

export function rankProfiles(profiles: readonly ProfileView[]): ProfileView[] {
  return [...profiles]
    .filter((p) => p.matchesPlayed > 0)
    .sort(
      (a, b) =>
        b.rating - a.rating ||
        b.wins - a.wins ||
        b.totalPnlCents - a.totalPnlCents,
    );
}

const pnlTone = (cents: number) =>
  cents > 0 ? "text-gain" : cents < 0 ? "text-loss" : "text-ink-2";

/** Players ranked by rating, as a ledger: hairline rows, figures in mono. */
export function Leaderboard() {
  const { publicKey } = useWallet();
  const profiles = useProfiles();
  if (profiles.loading)
    return (
      <p aria-live="polite" className="text-ink-3">
        Loading players…
      </p>
    );
  if (profiles.error && !profiles.data) {
    return (
      <Notice
        tone="error"
        title="Could not read the leaderboard"
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void profiles.refresh()}
          >
            Try again
          </Button>
        }
      >
        <p>Solana did not answer. Ratings and records are onchain and safe.</p>
      </Notice>
    );
  }
  const ranked = rankProfiles(profiles.data ?? []);
  if (ranked.length === 0)
    return (
      <section className="flex max-w-lg flex-col items-start gap-4">
        <h2 className="font-serif text-3xl leading-tight">
          No ranked matches yet.
        </h2>
        <p className="leading-relaxed text-ink-2">
          Be the first: a player appears here after their first settled match.
        </p>
        <Link href="/play" className={buttonClass("primary", "no-underline")}>
          Play a match
        </Link>
      </section>
    );
  const head = "caps py-3 font-normal";
  const cell = "py-3.5";
  return (
    <div className="-mx-1 overflow-x-auto px-1">
      <table className="w-full border-b border-line text-left text-sm">
        <caption className="sr-only">Players ranked by rating</caption>
        <thead className="border-b border-line-strong">
          <tr>
            <th scope="col" className={`${head} w-12`}>
              Rank
            </th>
            <th scope="col" className={head}>
              Player
            </th>
            <th scope="col" className={`${head} text-right`}>
              Rating
            </th>
            <th
              scope="col"
              className={`${head} hidden text-right sm:table-cell`}
            >
              <abbr title="Wins, losses, draws" className="no-underline">
                W L D
              </abbr>
            </th>
            <th scope="col" className={`${head} text-right`}>
              Total PnL
            </th>
            <th
              scope="col"
              className={`${head} hidden text-right sm:table-cell`}
            >
              Cards minted
            </th>
          </tr>
        </thead>
        <tbody>
          {ranked.map((p, i) => {
            const key = p.authority.toBase58();
            const you = publicKey?.equals(p.authority) ?? false;
            return (
              <tr
                key={key}
                aria-current={you ? "true" : undefined}
                className={`border-t border-line first:border-t-0 ${you ? "bg-raised" : ""}`}
              >
                <td className={`${cell} figure pl-2 text-ink-3`}>
                  {String(i + 1).padStart(2, "0")}
                </td>
                <td className={cell}>
                  <span className="figure text-ink">
                    {key === env.NEXT_PUBLIC_HOUSE_BOT
                      ? "House bot"
                      : shortKey(key)}
                  </span>
                  {you && <span className="caps ml-3 text-ink">you</span>}
                </td>
                <td className={`${cell} figure text-right text-base text-ink`}>
                  {p.rating}
                </td>
                <td
                  className={`${cell} figure hidden text-right text-ink-2 sm:table-cell`}
                >
                  {p.wins} {p.losses} {p.draws}
                </td>
                <td
                  className={`${cell} figure text-right ${pnlTone(p.totalPnlCents)}`}
                >
                  {formatPnl(p.totalPnlCents)}
                </td>
                <td
                  className={`${cell} figure hidden pr-2 text-right text-ink-2 sm:table-cell`}
                >
                  {p.cardsMinted}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
