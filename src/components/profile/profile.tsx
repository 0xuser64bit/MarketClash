"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import Link from "next/link";
import { Collection } from "@/components/collection/collection";
import {
  useBalance,
  useOwnedCards,
  useProfile,
} from "@/components/hooks/use-chain";
import { MyMatches } from "@/components/lobby/match-lists";
import { PageGate } from "@/components/site/page-loader";
import { Button, buttonClass } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { WalletButton } from "@/components/wallet/wallet-button";
import { RecordStrip } from "./record-strip";

/** Everything that belongs to the player: the record, every match and the card binder. */
export function Profile() {
  const { publicKey } = useWallet();
  const profile = useProfile(publicKey);
  const cards = useOwnedCards(publicKey);
  const balance = useBalance(publicKey);

  if (!publicKey) {
    return (
      <section
        aria-labelledby="profile-connect"
        className="flex max-w-lg flex-col items-start gap-4"
      >
        <h2 id="profile-connect" className="font-serif text-3xl leading-tight">
          Connect to see your profile.
        </h2>
        <p className="leading-relaxed text-ink-2">
          Your rating, matches and cards live onchain, so they are read from the
          wallet you connect.
        </p>
        <WalletButton />
      </section>
    );
  }

  if (profile.loading) {
    return <PageGate label="Reading your profile from Solana…" />;
  }
  if (profile.error && !profile.data) {
    return (
      <Notice
        tone="error"
        title="Could not read your player account"
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void profile.refresh()}
          >
            Try again
          </Button>
        }
      >
        <p>
          Solana did not answer. Your record and cards are onchain and safe.
        </p>
      </Notice>
    );
  }

  return (
    <div className="flex flex-col gap-14">
      {profile.data ? (
        <RecordStrip
          profile={profile.data}
          cards={cards.data?.length ?? 0}
          balance={balance.data}
        />
      ) : (
        <Notice tone="attention" title="No player profile yet">
          <p>
            Your profile is created when you claim your free starter deck in the
            lobby.
          </p>
          <p className="mt-3">
            <Link
              href="/play"
              className={buttonClass("secondary", "no-underline", "sm")}
            >
              Go to the lobby
            </Link>
          </p>
        </Notice>
      )}
      <MyMatches />
      <section
        aria-labelledby="collection-title"
        className="flex flex-col gap-6"
      >
        <h2
          id="collection-title"
          className="border-b border-line pb-3 font-serif text-2xl leading-tight"
        >
          Collection
        </h2>
        <Collection />
      </section>
    </div>
  );
}
