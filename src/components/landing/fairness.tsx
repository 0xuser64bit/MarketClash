import { NetworkStats } from "./network-stats";

const GUARANTEES = [
  [
    "Hidden moves",
    "Each call is a sha256 commitment. It opens only after the price window closes, so the other side cannot react to it.",
  ],
  [
    "Real prices",
    "The program reads Pyth Lazer prices from MagicBlock’s oracle on the rollup. It takes the snapshot and does the scoring.",
  ],
  [
    "Verifiable luck",
    "Market events and reward cards come from MagicBlock VRF, delivered by an authenticated callback.",
  ],
  [
    "Real time, no pop-ups",
    "Every move is a gasless Ephemeral Rollup transaction, about a quarter of a second from click to confirmed, signed by a match-only key.",
  ],
  [
    "Nobody can stall",
    "Every phase has a deadline. A missed one forfeits the round, and anyone can push a match forward or settle it.",
  ],
  [
    "Value stays on Solana",
    "Stakes wait in a program vault on Solana, cards are Token-2022 NFTs, and the rollup only ever holds the live match.",
  ],
] as const;

export function Fairness() {
  return (
    <div className="flex flex-col gap-12">
      <ul className="grid gap-px bg-line sm:grid-cols-2">
        {GUARANTEES.map(([title, body]) => (
          <li
            key={title}
            className="flex flex-col gap-2 bg-ground py-5 sm:pr-8 sm:even:pl-8"
          >
            <h3 className="font-medium text-ink">{title}</h3>
            <p className="text-sm leading-relaxed text-ink-2">{body}</p>
          </li>
        ))}
      </ul>
      <div className="flex flex-col gap-3">
        <h3 className="caps">From the program, now</h3>
        <NetworkStats />
      </div>
    </div>
  );
}
