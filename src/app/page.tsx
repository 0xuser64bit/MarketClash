import Link from "next/link";
import { Fairness } from "@/components/landing/fairness";
import { Hand } from "@/components/landing/hand";
import { LiveTicker } from "@/components/landing/live-ticker";
import { RoundTimeline } from "@/components/landing/round-timeline";
import { Scoring } from "@/components/landing/scoring";
import { Section } from "@/components/landing/section";
import { Specimens } from "@/components/landing/specimens";
import { buttonClass } from "@/components/ui/button";
import { env } from "@/env";
import { RULES, rarity } from "@/lib/rules";

const houseBot = Boolean(env.NEXT_PUBLIC_HOUSE_BOT);

export default function HomePage() {
  return (
    <main className="flex flex-1 flex-col">
      <section aria-labelledby="hero-title" className="shell">
        <div className="grid items-center gap-12 py-14 lg:grid-cols-[1.15fr_1fr] lg:py-24">
          <div className="flex flex-col items-start gap-7">
            <p className="caps">Market Clash · a card duel on Solana</p>
            <h1
              id="hero-title"
              className="font-serif text-[2.75rem] leading-[1.02] tracking-[-0.02em] sm:text-6xl lg:text-[4.25rem]"
            >
              <span className="block">Two players.</span>{" "}
              <span className="block">Three calls.</span>{" "}
              <span className="block text-ink-2">One live market.</span>
            </h1>
            <p className="max-w-xl text-lg leading-relaxed text-ink-2">
              Every card is a leveraged position on a real asset. Each round you
              play one, call it long or short against live oracle prices, and
              after {RULES.rounds} rounds the higher PnL takes the match.
            </p>
            <div className="flex flex-wrap items-center gap-x-7 gap-y-2">
              <Link href="/play" className={buttonClass("primary", "", "lg")}>
                Play on devnet
              </Link>
              <Link
                href="#round"
                className="inline-flex h-12 items-center text-[0.9375rem] text-ink-2 transition-colors hover:text-ink"
              >
                How a round works ↓
              </Link>
            </div>
            <p className="max-w-md text-sm leading-relaxed text-ink-3">
              Free to play. The guest wallet and test SOL take one click, your
              first three cards (SOL, BTC and ETH at {rarity(0).leverage}×) take
              one signature
              {houseBot ? ", and the house bot is always seated." : "."}
            </p>
          </div>
          <Hand />
        </div>
      </section>

      <section aria-labelledby="tape-title" className="border-t border-line">
        <div className="shell flex items-baseline justify-between gap-4 py-3">
          <h2 id="tape-title" className="caps">
            Live from the oracle
          </h2>
          <p className="caps hidden sm:block">
            Pyth Lazer via MagicBlock · every second · last 30 s
          </p>
        </div>
        <div className="border-t border-line">
          <div className="shell">
            <LiveTicker />
          </div>
        </div>
      </section>

      <Section
        id="round"
        eyebrow="The round"
        title="Call it, watch it, see it scored."
        lede={
          <p>
            A match is three of these. The only decision is yours, and it is
            made before the price moves.
          </p>
        }
      >
        <RoundTimeline />
      </Section>

      <Section
        id="scoring"
        eyebrow="The score"
        title="PnL is price move times leverage."
        lede={
          <p>
            Each position is worth the price change times the card&apos;s
            leverage, then the round&apos;s market event, then the card&apos;s
            stop-loss and a take-profit cap. Below, two positions on the same
            0.42% rise.
          </p>
        }
      >
        <Scoring />
      </Section>

      <Section
        id="cards"
        eyebrow="The cards"
        title="Rarer cards hit harder and stop out sooner."
        lede={
          <p>
            Cards are Token-2022 NFTs in your wallet; the program enforces their
            stats. Starter decks are three Commons. The winner of a fully played
            match mints a new card, its asset and grade rolled by VRF.
          </p>
        }
      >
        <Specimens />
      </Section>

      <Section
        id="onchain"
        eyebrow="The proof"
        title="Decided onchain, not by this page."
        lede={
          <p>
            The client draws the match and proposes moves. The program checks
            ownership, deadlines, commitments and prices, and keeps the score,
            so a modified client cannot win anything it did not earn.
          </p>
        }
      >
        <Fairness />
      </Section>

      <section aria-labelledby="start-title" className="border-t border-line">
        <div className="shell flex flex-col items-start gap-6 py-16 sm:flex-row sm:items-end sm:justify-between lg:py-20">
          <div className="flex flex-col gap-3">
            <h2
              id="start-title"
              className="font-serif text-3xl leading-tight sm:text-4xl"
            >
              Three free cards are waiting.
            </h2>
            <p className="max-w-lg text-ink-2">
              Connect any wallet or use the guest wallet. One transaction
              creates your profile and mints your starter deck.
            </p>
          </div>
          <Link href="/play" className={buttonClass("primary", "", "lg")}>
            Claim your starter deck
          </Link>
        </div>
      </section>
    </main>
  );
}
