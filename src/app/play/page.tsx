import type { Metadata } from "next";
import { Lobby } from "@/components/lobby/lobby";

export const metadata: Metadata = { title: "Play" };

export default function PlayPage() {
  return (
    <main className="shell flex flex-1 flex-col gap-10 py-10 lg:py-14">
      <header className="flex flex-col gap-2">
        <p className="caps">Lobby</p>
        <h1 className="font-serif text-4xl leading-tight sm:text-5xl">Play</h1>
      </header>
      <Lobby />
    </main>
  );
}
