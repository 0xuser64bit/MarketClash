import type { Metadata } from "next";
import { Leaderboard } from "@/components/leaderboard/leaderboard";

export const metadata: Metadata = { title: "Leaderboard" };

export default function LeaderboardPage() {
  return (
    <main className="shell flex flex-1 flex-col gap-10 py-10 lg:py-14">
      <header className="flex max-w-2xl flex-col gap-3">
        <p className="caps">Rankings</p>
        <h1 className="font-serif text-4xl leading-tight sm:text-5xl">
          Leaderboard
        </h1>
        <p className="leading-relaxed text-ink-2">
          Ratings and records are written by the program when a match settles,
          so nobody can edit their place here.
        </p>
      </header>
      <Leaderboard />
    </main>
  );
}
