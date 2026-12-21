import Link from "next/link";
import { CardImage } from "@/components/cards/card-image";
import { buttonClass } from "@/components/ui/button";
import { RULES, rarity } from "@/lib/rules";

/**
 * The closing spread: a giant serif promise with the starter hand dealt off the
 * bottom edge, and the one ink action.
 */
export function FinalCta() {
  return (
    <section
      aria-labelledby="start-title"
      className="relative isolate overflow-hidden border-t border-line bg-raised"
    >
      <div className="shell grid items-end gap-10 pt-16 pb-0 sm:grid-cols-[1.15fr_0.85fr] sm:gap-6 lg:pt-24">
        <div className="flex flex-col items-start gap-6 pb-16 lg:pb-24">
          <p className="caps">Your first hand</p>
          <h2
            id="start-title"
            className="font-serif text-[2.6rem] leading-[0.98] tracking-[-0.028em] sm:text-6xl lg:text-7xl"
          >
            Three free cards
            <br />
            <span className="text-ink-3">are waiting.</span>
          </h2>
          <p className="max-w-md leading-relaxed text-ink-2">
            Open the guest wallet or connect your own. One signature mints a
            starter hand of SOL, BTC and ETH at {rarity(0).leverage}×.
          </p>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <Link
              href="/play"
              className={buttonClass("primary", "group", "lg")}
            >
              Claim your starter deck
              <span
                aria-hidden
                className="transition-transform duration-200 ease-out group-hover:translate-x-0.5"
              >
                →
              </span>
            </Link>
            <span className="text-xs text-ink-3">
              Best of {RULES.rounds} · Free to start · Devnet SOL included
            </span>
          </div>
        </div>

        <div
          aria-hidden
          className="relative mx-auto h-56 w-full max-w-[22rem] sm:h-72 lg:h-80"
        >
          <div className="absolute bottom-[-2.5rem] left-1/2 w-[38%] -translate-x-[128%] rotate-[-10deg] opacity-95 motion-safe:animate-deal">
            <CardImage
              assetIndex={1}
              rarityIndex={0}
              width={150}
              decorative
              className="w-full rounded-card shadow-card"
            />
          </div>
          <div
            className="absolute bottom-[-3.5rem] left-1/2 w-[40%] -translate-x-[50%] rotate-[1deg] motion-safe:animate-deal"
            style={{ animationDelay: "90ms" }}
          >
            <CardImage
              assetIndex={0}
              rarityIndex={0}
              width={160}
              decorative
              className="w-full rounded-card shadow-lift"
            />
          </div>
          <div
            className="absolute bottom-[-2.5rem] left-1/2 w-[38%] translate-x-[28%] rotate-[11deg] motion-safe:animate-deal"
            style={{ animationDelay: "180ms" }}
          >
            <CardImage
              assetIndex={2}
              rarityIndex={0}
              width={150}
              decorative
              className="w-full rounded-card shadow-card"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
