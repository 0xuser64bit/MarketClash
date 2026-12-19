import type { Metadata } from "next";
import { Collection } from "@/components/collection/collection";

export const metadata: Metadata = { title: "Collection" };

export default function CollectionPage() {
  return (
    <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Collection</h1>
        <p className="mt-1 text-foreground/60">
          Your Market Clash cards: Token-2022 NFTs whose stats are enforced by
          the program.
        </p>
      </div>
      <Collection />
    </main>
  );
}
