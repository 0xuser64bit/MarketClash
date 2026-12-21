import type { Metadata } from "next";
import { Suspense } from "react";
import { MatchRoom } from "@/components/match/match-room";
import { PageLoader } from "@/components/site/page-loader";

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
    <main className="shell relative flex flex-1 flex-col py-8 lg:py-10">
      <h1 className="sr-only">Match</h1>
      <Suspense fallback={<PageLoader label="Loading the match…" />}>
        <Room params={params} />
      </Suspense>
    </main>
  );
}
