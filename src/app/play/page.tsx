import type { Metadata } from "next";
import { Lobby } from "@/components/lobby/lobby";

export const metadata: Metadata = { title: "Play" };

export default function PlayPage() {
  return (
    <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Play</h1>
        <p className="mt-1 text-foreground/60">
          Build a three-card loadout, then challenge the house or another
          player.
        </p>
      </div>
      <Lobby />
    </main>
  );
}
