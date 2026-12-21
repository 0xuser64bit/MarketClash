import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { HAS_HOUSE_BOT } from "@/lib/house-bots";
import { RULES, rarity } from "@/lib/rules";
import { HeroStage } from "./hero-stage";
import styles from "./hero.module.css";

/**
 * The opening spread: the thesis set huge on ink while a hand of real cards floats
 * over a drawn tape. Quiet copy, loud cards — everything else on the page calms down
 * from here.
 */
export function Hero() {
  return (
    <section
      aria-labelledby="hero-title"
      className={`relative isolate overflow-hidden bg-ink text-paper ${styles.hero}`}
    >
      <div aria-hidden className={styles.grid} />
      <div className="shell relative grid items-center gap-12 pt-14 pb-16 lg:min-h-[41rem] lg:grid-cols-[1.04fr_0.96fr] lg:gap-6 lg:pt-16 lg:pb-20">
        <div className="flex flex-col items-start gap-7">
          <p className="caps flex flex-wrap items-center gap-x-3 gap-y-1 text-paper/55">
            <span className="flex items-center gap-2 text-paper/80">
              <span
                aria-hidden
                className={`size-1.5 rounded-full bg-gain-bright ${styles.liveDot}`}
              />
              Live on Solana
            </span>
            <span className="text-paper/25 sm:hidden">
              <span className="hidden sm:inline">/</span>
            </span>
            <span className="text-paper/25 hidden sm:inline">/</span>
            <span>1v1 · Three cards · Three rounds</span>
          </p>

          <h1 id="hero-title" className={styles.title}>
            <span className="block">Two players.</span>{" "}
            <span className="block">Three calls.</span>{" "}
            <span className={`block text-gain-bright ${styles.lastLine}`}>
              One live market.
            </span>
          </h1>

          <p className="max-w-[31rem] text-lg leading-relaxed text-paper/68">
            Every card is a leveraged long or short on a live crypto price. Play
            three, out-earn your rival, settle onchain.
          </p>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <Link
              href="/play"
              className={buttonClass("inverse", "group", "lg")}
            >
              Play on devnet
              <span
                aria-hidden
                className="transition-transform duration-200 ease-out group-hover:translate-x-0.5"
              >
                →
              </span>
            </Link>
            <Link
              href="#round"
              className="inline-flex h-12 items-center gap-2 text-[0.9375rem] text-paper/65 transition-colors hover:text-paper"
            >
              See a round played
              <span aria-hidden>↓</span>
            </Link>
          </div>

          <p className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[0.8125rem] text-paper/45">
            <span>Free starter deck</span>
            <span aria-hidden className="text-paper/20">
              ·
            </span>
            <span>No install, one click</span>
            {HAS_HOUSE_BOT && (
              <>
                <span aria-hidden className="text-paper/20">
                  ·
                </span>
                <span>House bot online</span>
              </>
            )}
          </p>
        </div>

        <HeroStage />
      </div>

      <div
        aria-hidden
        className="shell relative flex items-center justify-between border-t border-paper/10 pt-4 pb-5 text-[0.6875rem] tracking-[0.09em] text-paper/35 uppercase"
      >
        <span>Starter hand · SOL, BTC, ETH at {rarity(0).leverage}×</span>
        <span className="hidden sm:block">
          Best of {RULES.rounds} · Oracle-priced · VRF rolled
        </span>
      </div>
    </section>
  );
}
