import type { Metadata } from "next";
import { Leaderboard } from "@/components/leaderboard/leaderboard";

export const metadata: Metadata = { title: "Leaderboard" };

export default function LeaderboardPage() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Leaderboard</h1>
        <p className="mt-1 text-foreground/60">
          Ratings and records are written by the program at settlement.
        </p>
      </div>
      <Leaderboard />
    </main>
  );
}
