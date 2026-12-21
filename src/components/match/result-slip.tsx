import { useId } from "react";
import type { MatchView } from "@/chain/client";
import { formatPnl } from "@/lib/rules";

/** The headline for a finished or voided match, from the viewer's seat if they have one. */
export function resultTitle(
  match: Pick<MatchView, "status" | "winner">,
  seat: 0 | 1 | null,
  names: readonly [string, string],
): string {
  if (match.status === "voided") return "Match voided";
  if (match.winner === 2) return "Draw";
  if (seat === null) return `${names[match.winner as 0 | 1]} won`;
  return match.winner === seat ? "You won" : "You lost";
}

const tone = (cents: number) =>
  cents > 0 ? "text-gain" : cents < 0 ? "text-loss" : "text-ink-2";

/**
 * The settlement slip: the result in a serif headline, each seat's total as a ledger
 * line, then whatever the viewer can do next.
 */
export function ResultSlip({
  match,
  seat,
  names,
  children,
}: {
  match: Pick<MatchView, "status" | "winner" | "totals">;
  seat: 0 | 1 | null;
  names: readonly [string, string];
  children?: React.ReactNode;
}) {
  const id = useId();
  // The viewer's own line first.
  const order: (0 | 1)[] = seat === 1 ? [1, 0] : [0, 1];
  const status =
    match.status === "voided"
      ? "Voided"
      : match.status === "finished" && match.winner === 2
        ? "Draw"
        : "Final";
  return (
    <section
      aria-labelledby={id}
      className="flex flex-col gap-5 rounded-sm border border-line border-t-2 border-t-ink bg-raised p-5 shadow-card sm:p-6"
    >
      <header className="flex flex-col gap-1 border-b border-line pb-4">
        <div className="flex items-center justify-between gap-3">
          <p className="caps">Result</p>
          <span className="caps">{status}</span>
        </div>
        <h2 id={id} className="font-serif text-4xl leading-tight">
          {resultTitle(match, seat, names)}
        </h2>
      </header>
      {match.status === "finished" && (
        <dl className="flex flex-col">
          {order.map((s) => (
            <div
              key={s}
              className="flex items-baseline justify-between gap-3 border-b border-line py-2.5"
            >
              <dt className="flex items-baseline gap-2 text-ink-2">
                {s === seat ? "You" : names[s]}
                {match.winner === s && <span className="caps">Winner</span>}
              </dt>
              <dd className={`figure text-lg ${tone(match.totals[s])}`}>
                {formatPnl(match.totals[s])}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {children}
    </section>
  );
}
