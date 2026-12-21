import Link from "next/link";
import { PROOF_STEPS } from "./proof-steps";
import { NetworkStats } from "./network-stats";

/**
 * The proof band: three receipts from the program on ink, plus live counters read
 * from its config account. Short claims, no assurances the chain does not keep.
 */
export function Proof() {
  return (
    <section
      id="onchain"
      aria-labelledby="onchain-title"
      className="relative isolate overflow-hidden bg-ink text-paper"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(48rem_30rem_at_22%_10%,rgb(143_98_16/0.18),transparent_65%),radial-gradient(40rem_28rem_at_88%_96%,rgb(20_122_74/0.16),transparent_68%)]"
      />
      <div className="shell relative grid gap-12 py-16 lg:grid-cols-[0.92fr_1.08fr] lg:gap-16 lg:py-24">
        <header className="flex flex-col items-start gap-5">
          <p className="caps text-paper/50">The proof</p>
          <h2
            id="onchain-title"
            className="font-serif text-[2.5rem] leading-[1.02] tracking-[-0.025em] sm:text-5xl"
          >
            <span className="block">Decided by the program,</span>{" "}
            <span className="block text-gold-bright">not by this page.</span>
          </h2>
          <p className="max-w-sm leading-relaxed text-paper/60">
            The browser proposes. The program checks ownership, deadlines,
            prices and the score, so a modified client wins nothing it did not
            earn.
          </p>
          <Link
            href="/play"
            className="mt-2 inline-flex items-center gap-2 text-sm text-paper/70 underline decoration-paper/25 underline-offset-4 transition-colors hover:text-paper"
          >
            Take a seat on devnet
            <span aria-hidden>→</span>
          </Link>
        </header>

        <div className="flex flex-col gap-10">
          <ol className="flex flex-col">
            {PROOF_STEPS.map((step) => (
              <li
                key={step.number}
                className="grid grid-cols-[2.25rem_1fr] gap-x-3 border-t border-paper/12 py-6 first:border-t-0 first:pt-0 last:pb-0"
              >
                <span className="figure pt-1 text-xs text-paper/35">
                  {step.number}
                </span>
                <div className="flex flex-col gap-1.5">
                  <p className="caps text-gold-bright/90">{step.label}</p>
                  <h3 className="font-serif text-2xl leading-tight">
                    {step.title}
                  </h3>
                  <p className="max-w-md text-sm leading-relaxed text-paper/55">
                    {step.body}
                  </p>
                  <p className="figure mt-1.5 text-xs text-paper/40">
                    {step.code}
                  </p>
                </div>
              </li>
            ))}
          </ol>
          <div className="flex flex-col gap-4">
            <h3 className="caps text-paper/50">From the program, right now</h3>
            <NetworkStats />
          </div>
        </div>
      </div>
    </section>
  );
}
