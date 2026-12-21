import { CardShowcase } from "@/components/landing/card-showcase";
import { FinalCta } from "@/components/landing/final-cta";
import { Hero } from "@/components/landing/hero";
import { LiveTicker } from "@/components/landing/live-ticker";
import { Proof } from "@/components/landing/proof";
import { RoundDemo } from "@/components/landing/round-demo";

export default function HomePage() {
  return (
    <main className="flex flex-1 flex-col">
      <Hero />
      <LiveTicker />

      <section
        id="round"
        aria-labelledby="round-title"
        className="scroll-mt-8 border-b border-line py-16 lg:py-24"
      >
        <div className="shell flex flex-col gap-10">
          <header className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between lg:gap-10">
            <div className="flex max-w-2xl flex-col gap-4">
              <p className="caps">The round</p>
              <h2
                id="round-title"
                className="font-serif text-3xl leading-[1.05] tracking-[-0.018em] sm:text-5xl"
              >
                <span className="block">Call it. Watch it.</span>{" "}
                <span className="block">See it scored.</span>
              </h2>
            </div>
            <p className="max-w-xs text-sm leading-relaxed text-ink-2 lg:pb-1.5 lg:text-right">
              One card, one side, one price window. Every figure below is
              computed by the program’s own rules.
            </p>
          </header>
          <RoundDemo />
        </div>
      </section>

      <section
        id="cards"
        aria-labelledby="cards-title"
        className="scroll-mt-8 border-b border-line bg-sunken py-16 lg:py-24"
      >
        <div className="shell flex flex-col gap-10 lg:gap-14">
          <header className="flex max-w-3xl flex-col gap-4">
            <p className="caps">The cards</p>
            <h2
              id="cards-title"
              className="font-serif text-3xl leading-[1.05] tracking-[-0.018em] sm:text-5xl"
            >
              Rarer cards hit harder, and stop out sooner.
            </h2>
            <p className="max-w-xl leading-relaxed text-ink-2">
              Four printing grades of every asset. Everyone starts with three
              Commons; winning a match mints the rest.
            </p>
          </header>
          <CardShowcase />
        </div>
      </section>

      <Proof />
      <FinalCta />
    </main>
  );
}
