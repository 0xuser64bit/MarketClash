"use client";

import Link from "next/link";
import { useMemo } from "react";
import { DEFAULT_VALIDATOR, validatorByIdentity } from "@/chain/validators";
import { useActivity } from "@/components/hooks/use-activity";
import { useMatch } from "@/components/hooks/use-match";
import { PageGate } from "@/components/site/page-loader";
import { Notice } from "@/components/ui/notice";
import { parseMatchKey } from "./match-key";
import { ProofPanel } from "./proof-panel";

/**
 * The onchain evidence for one match, on its own page so the arena stays the
 * match room. The transaction tape lists what this browser sent from that room;
 * everything else reads the match account live.
 */
export function MatchProof({ address }: { address: string }) {
  const matchKey = useMemo(() => parseMatchKey(address), [address]);
  const live = useMatch(matchKey);
  const { entries } = useActivity(address);
  const match = live.match;
  const validator =
    live.validator ??
    (match ? validatorByIdentity(match.validator) : undefined) ??
    DEFAULT_VALIDATOR;

  if (
    !matchKey ||
    live.location === "missing" ||
    (!match && live.location !== "loading")
  ) {
    return (
      <Notice tone="error" title="No such match">
        <p>
          Nothing lives at this address. The match may have been cancelled
          before anyone joined.
        </p>
      </Notice>
    );
  }
  if (!match) {
    return <PageGate label="Finding the match on Solana…" />;
  }
  return (
    <div className="flex flex-col gap-6">
      <ProofPanel
        match={match}
        onEr={live.location === "delegated"}
        validatorLabel={validator.label}
        validatorRpc={validator}
        entries={entries}
      />
      <p>
        <Link
          href={`/match/${address}`}
          className="text-sm text-ink-2 underline hover:text-ink"
        >
          ← Back to the match
        </Link>
      </p>
    </div>
  );
}
