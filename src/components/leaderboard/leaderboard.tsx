"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import type { ProfileView } from "@/chain/client";
import { useProfiles } from "@/components/hooks/use-chain";
import { shortKey } from "@/components/wallet/wallet-button";
import { env } from "@/env";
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

export function Leaderboard() {
  const { publicKey } = useWallet();
  const profiles = useProfiles();
  if (profiles.loading)
    return <p className="text-foreground/60">Loading players…</p>;
  const ranked = rankProfiles(profiles.data ?? []);
  if (ranked.length === 0)
    return (
      <p className="text-foreground/70">No ranked matches yet. Be the first.</p>
    );
  return (
    <div className="overflow-x-auto rounded-2xl border border-white/10">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">Players ranked by rating</caption>
        <thead className="bg-white/[0.03] text-xs tracking-wide text-foreground/50 uppercase">
          <tr>
            <th scope="col" className="px-4 py-3">
              #
            </th>
            <th scope="col" className="px-4 py-3">
              Player
            </th>
            <th scope="col" className="px-4 py-3 text-right">
              Rating
            </th>
            <th scope="col" className="px-4 py-3 text-right">
              W / L / D
            </th>
            <th scope="col" className="px-4 py-3 text-right">
              Total PnL
            </th>
            <th scope="col" className="px-4 py-3 text-right">
              Cards minted
            </th>
          </tr>
        </thead>
        <tbody>
          {ranked.map((p, i) => {
            const key = p.authority.toBase58();
            const you = publicKey?.equals(p.authority);
            return (
              <tr
                key={key}
                className={`border-t border-white/5 ${you ? "bg-violet-500/10" : ""}`}
              >
                <td className="px-4 py-3 text-foreground/50">{i + 1}</td>
                <td className="px-4 py-3 font-mono">
                  {key === env.NEXT_PUBLIC_HOUSE_BOT
                    ? "House bot"
                    : shortKey(key)}
                  {you && (
                    <span className="ml-2 font-sans text-xs text-violet-300">
                      you
                    </span>
                  )}
                </td>
                <td className="px-4 py-3 text-right font-semibold">
                  {p.rating}
                </td>
                <td className="px-4 py-3 text-right">
                  {p.wins} / {p.losses} / {p.draws}
                </td>
                <td
                  className={`px-4 py-3 text-right ${p.totalPnlCents >= 0 ? "text-emerald-300" : "text-rose-300"}`}
                >
                  {formatPnl(p.totalPnlCents)}
                </td>
                <td className="px-4 py-3 text-right">{p.cardsMinted}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
