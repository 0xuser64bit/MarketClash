import Link from "next/link";
import { LiveTicker } from "@/components/landing/live-ticker";
import { NetworkStats } from "@/components/landing/network-stats";
import { buttonClass } from "@/components/ui/button";
import { cardImagePath } from "@/lib/card-art";
import { RULES } from "@/lib/rules";

const STEPS = [
  {
    title: "Pick a card and a side",
    body: "Each round, both players secretly choose one of their three cards (an asset and its leverage) and go long or short. Moves are hash commitments, so nobody can copy you.",
  },
  {
    title: "Ride the live price",
    body: `Once both moves are locked, the program snapshots MagicBlock oracle prices and opens a ${RULES.minWindowSecs} to ${RULES.maxWindowSecs} second price window. Watch your asset tick in real time.`,
  },
  {
    title: "Reveal and score",
    body: `When the window closes, moves reveal and PnL is computed onchain: price move × leverage, a random market event, stop-loss and take-profit. After ${RULES.rounds} rounds the higher total PnL wins; round wins break a tie.`,
  },
  {
    title: "Settle on Solana",
    body: "The final state returns to Solana, the escrow pays the winner, ratings update, and the winner mints a new card with VRF-rolled rarity.",
  },
];

const TECH = [
  [
    "Ephemeral Rollups",
    "Every move runs on a MagicBlock ER: gasless, a few hundred milliseconds from click to confirmed, and no wallet pop-ups mid-match.",
  ],
  [
    "Verifiable randomness",
    "Market events and reward rarity come from MagicBlock VRF, delivered by an authenticated callback.",
  ],
  [
    "Onchain price oracle",
    "Pyth Lazer prices via MagicBlock's oracle accounts, read directly by the program when it scores.",
  ],
  [
    "Real assets",
    "Cards are Token-2022 NFTs with onchain metadata. Stakes are escrowed in a program vault.",
  ],
];

/** [asset, rarity] pairs for the hero: SOL Legendary, BTC Epic, ETH Rare, BONK, WIF, JUP. */
const HERO_CARDS = [
  [0, 3],
  [1, 2],
  [2, 1],
  [3, 0],
  [4, 2],
  [5, 3],
] as const;

export default function HomePage() {
  return (
    <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-16 px-4 py-12 sm:px-6">
      <section className="grid items-center gap-10 lg:grid-cols-[1.1fr_1fr]">
        <div className="flex flex-col gap-6">
          <p className="w-fit rounded-full border border-violet-400/30 bg-violet-500/10 px-3 py-1 text-xs font-medium text-violet-200">
            Play the market · MagicBlock Solana Blitz
          </p>
          <h1 className="text-5xl font-extrabold tracking-tight sm:text-6xl">
            Market Clash
          </h1>
          <p className="max-w-xl text-lg text-foreground/70">
            A 1v1 trading card game on live crypto prices. Build a deck of
            leveraged asset cards, call the next move, and beat your
            opponent&apos;s PnL in fast three-round battles, fully onchain.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/play"
              className={buttonClass("primary", "px-6 py-3 text-base")}
            >
              Play free on devnet
            </Link>
            <Link
              href="#how"
              className={buttonClass("secondary", "px-6 py-3 text-base")}
            >
              How it works
            </Link>
          </div>
          <NetworkStats />
        </div>
        <div className="grid grid-cols-3 gap-3" aria-hidden>
          {HERO_CARDS.map(([assetIndex, rarityIndex], i) => (
            // eslint-disable-next-line @next/next/no-img-element -- static decorative card art
            <img
              key={`${assetIndex}-${rarityIndex}`}
              src={cardImagePath(assetIndex, rarityIndex)}
              alt=""
              className={`w-full drop-shadow-2xl ${i % 2 === 1 ? "translate-y-6" : ""}`}
            />
          ))}
        </div>
      </section>

      <section aria-labelledby="ticker-title" className="flex flex-col gap-4">
        <h2 id="ticker-title" className="text-xl font-semibold">
          Live from the oracle
        </h2>
        <LiveTicker />
      </section>

      <section
        id="how"
        aria-labelledby="how-title"
        className="flex flex-col gap-6"
      >
        <h2 id="how-title" className="text-3xl font-bold tracking-tight">
          How a match works
        </h2>
        <ol className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((step, i) => (
            <li
              key={step.title}
              className="rounded-2xl border border-white/10 bg-[#11151d] p-5"
            >
              <p className="text-sm font-semibold text-violet-300">
                Step {i + 1}
              </p>
              <h3 className="mt-1 text-lg font-semibold">{step.title}</h3>
              <p className="mt-2 text-sm text-foreground/65">{step.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="tech-title" className="flex flex-col gap-6">
        <h2 id="tech-title" className="text-3xl font-bold tracking-tight">
          Why it runs onchain
        </h2>
        <ul className="grid gap-4 md:grid-cols-2">
          {TECH.map(([title, body]) => (
            <li key={title} className="rounded-2xl border border-white/10 p-5">
              <h3 className="font-semibold">{title}</h3>
              <p className="mt-2 text-sm text-foreground/65">{body}</p>
            </li>
          ))}
        </ul>
        <div>
          <Link
            href="/play"
            className={buttonClass("primary", "px-6 py-3 text-base")}
          >
            Claim your starter deck
          </Link>
        </div>
      </section>
    </main>
  );
}
