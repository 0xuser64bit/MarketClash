import type { Metadata } from "next";
import { Suspense } from "react";
import { MatchProof } from "@/components/match/match-proof";
import { PageLoader } from "@/components/site/page-loader";

export const metadata: Metadata = { title: "Onchain proof" };

async function Proof({
  params,
}: {
  params: PageProps<"/match/[address]/proof">["params"];
}) {
  const { address } = await params;
  return <MatchProof address={address} />;
}

export default function ProofPage({
  params,
}: PageProps<"/match/[address]/proof">) {
  return (
    <main className="shell relative flex flex-1 flex-col gap-10 py-10 lg:py-14">
      <header className="flex max-w-2xl flex-col gap-3">
        <p className="caps">Evidence</p>
        <h1 className="font-serif text-4xl leading-tight sm:text-5xl">
          Onchain proof
        </h1>
        <p className="leading-relaxed text-ink-2">
          Where the match lives, which rollup ran it, and every transaction this
          browser sent — each with its time and an explorer link.
        </p>
      </header>
      <Suspense fallback={<PageLoader label="Loading the proof…" />}>
        <Proof params={params} />
      </Suspense>
    </main>
  );
}
