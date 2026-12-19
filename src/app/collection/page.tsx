import type { Metadata } from "next";
import { Collection } from "@/components/collection/collection";

export const metadata: Metadata = { title: "Collection" };

export default function CollectionPage() {
  return (
    <main className="shell flex flex-1 flex-col gap-10 py-10 lg:py-14">
      <header className="flex max-w-2xl flex-col gap-3">
        <p className="caps">Your cards</p>
        <h1 className="font-serif text-4xl leading-tight sm:text-5xl">
          Collection
        </h1>
        <p className="leading-relaxed text-ink-2">
          Each card is a Token-2022 NFT in your wallet. Its leverage and
          stop-loss are enforced by the program, and its serial is its place in
          the print run.
        </p>
      </header>
      <Collection />
    </main>
  );
}
