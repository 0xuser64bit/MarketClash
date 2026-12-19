import { RULES } from "@/lib/rules";

/** One round as a timing diagram: column widths follow the phases' rough lengths. */
const PHASES = [
  {
    title: "Commit",
    time: `up to ${RULES.commitSecs} s`,
    body: "Both players pick one unplayed card and a side, long or short. Only a hash goes onchain, so neither can copy the other.",
    rule: "bg-ink-3",
  },
  {
    title: "Price window",
    time: `${RULES.minWindowSecs} to ${RULES.maxWindowSecs} s, set by the creator`,
    body: "The program snapshots the oracle price of every card in play, then both of you watch the line move.",
    rule: "bg-paper",
  },
  {
    title: "Reveal",
    time: "automatic",
    body: "At the close, moves open and the program scores them. A match-only session key signs, so there is nothing to click.",
    rule: "bg-ink-3",
  },
] as const;

export function RoundTimeline() {
  return (
    <div className="flex flex-col gap-8">
      <ol className="grid gap-8 sm:grid-cols-[3fr_4fr_2.5fr] sm:gap-0">
        {PHASES.map((phase, i) => (
          <li key={phase.title} className="flex flex-col gap-3 sm:pr-6">
            <div aria-hidden className={`h-0.5 ${phase.rule}`} />
            <p className="figure flex items-baseline justify-between gap-3 text-xs text-ink-3">
              <span>0{i + 1}</span>
              <span>{phase.time}</span>
            </p>
            <h3 className="font-serif text-xl text-ink">{phase.title}</h3>
            <p className="text-sm leading-relaxed text-ink-2">{phase.body}</p>
          </li>
        ))}
      </ol>
      <p className="flex flex-col gap-1 border-t border-line pt-6 text-sm leading-relaxed text-ink-2 sm:flex-row sm:gap-6">
        <span className="figure shrink-0 text-ink">
          × {RULES.rounds} rounds
        </span>
        <span>
          The higher total PnL wins; round wins break a tie. A seat that misses
          a deadline forfeits the round, so nobody can stall. Then the match
          returns to Solana, the pot pays the winner, ratings update, and the
          winner mints a new card.
        </span>
      </p>
    </div>
  );
}
