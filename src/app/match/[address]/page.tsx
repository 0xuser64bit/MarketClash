import type { Metadata } from "next";
import { Suspense } from "react";
import { MatchRoom } from "@/components/match/match-room";

export const metadata: Metadata = { title: "Match" };

async function Room({
  params,
}: {
  params: PageProps<"/match/[address]">["params"];
}) {
  const { address } = await params;
  return <MatchRoom address={address} />;
}

export default function MatchPage({ params }: PageProps<"/match/[address]">) {
  return (
    <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-4 px-4 py-6 sm:px-6">
      <h1 className="sr-only">Match</h1>
      <Suspense fallback={<p className="text-foreground/60">Loading match…</p>}>
        <Room params={params} />
      </Suspense>
    </main>
  );
}
