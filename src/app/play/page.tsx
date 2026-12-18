import type { Metadata } from "next";
import { GameHost } from "@/components/game/game-host";

export const metadata: Metadata = { title: "Play · Market Clash" };

export default function PlayPage() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4 px-6 py-10">
      <h1 className="text-2xl font-semibold">Play</h1>
      <GameHost />
    </main>
  );
}
