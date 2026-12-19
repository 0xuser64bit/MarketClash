import {
  DIRECTION_LONG,
  DIRECTION_SHORT,
  type Direction,
  MARKET_EVENTS,
  RULES,
  asset,
  formatPnl,
  marketEvent,
  movePpm,
  positionPnlCents,
  rarity,
} from "@/lib/rules";

interface Example {
  readonly round: number;
  readonly assetIndex: number;
  readonly rarityIndex: number;
  readonly direction: Direction;
  readonly start: bigint;
  readonly end: bigint;
  readonly event: number;
}

/** Two positions on the same move: a long that pays twice, a short that stops out. */
export const EXAMPLES: readonly Example[] = [
  {
    round: 1,
    assetIndex: 0,
    rarityIndex: 2,
    direction: DIRECTION_LONG,
    start: 18_240_000_000n,
    end: 18_316_608_000n,
    event: 1,
  },
  {
    round: 2,
    assetIndex: 1,
    rarityIndex: 0,
    direction: DIRECTION_SHORT,
    start: 10_412_500_000_000n,
    end: 10_456_232_500_000n,
    event: 0,
  },
];

const price = (raw: bigint) =>
  `$${(Number(raw) / 1e8).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const pct = (ppm: bigint) =>
  `${ppm >= 0n ? "+" : "−"}${(Math.abs(Number(ppm)) / 10_000).toFixed(2)}%`;

const tone = (cents: number) =>
  cents > 0 ? "text-gain" : cents < 0 ? "text-loss" : "text-ink";

/**
 * A worked round as a trade confirmation, computed by the same scoring code the client
 * mirrors from the program, so the example cannot drift from the rules.
 */
function Ticket({ example }: { example: Example }) {
  const a = asset(example.assetIndex);
  const r = rarity(example.rarityIndex);
  const e = marketEvent(example.event);
  const long = example.direction === DIRECTION_LONG;
  const moved = movePpm(example.start, example.end) ?? 0n;
  const raw = Number((long ? moved : -moved) * BigInt(r.leverage));
  const result = positionPnlCents(
    example.direction,
    example.start,
    example.end,
    example.rarityIndex,
    example.event,
  );
  // Only money is coloured: a rising price is not a gain for a short.
  const rows: [string, string, { text: string; cents?: number }?][] = [
    [
      "Price",
      `${price(example.start)} → ${price(example.end)}`,
      { text: pct(moved) },
    ],
    [
      "Leverage",
      `${r.leverage}× on $${(RULES.marginCents / 100).toLocaleString("en-US")} margin`,
      { text: formatPnl(raw), cents: raw },
    ],
    ["Market event", `${e.name}: ${e.effect}`],
    [
      "Limits",
      `stop-loss −$${(r.stopLossCents / 100).toLocaleString("en-US")}, take-profit +$${(RULES.takeProfitCents / 100).toLocaleString("en-US")}`,
    ],
  ];
  return (
    <article
      aria-label={`Round ${example.round} example`}
      className="flex flex-col rounded-sm border border-line-strong"
    >
      <header className="flex items-baseline justify-between gap-3 border-b border-line px-5 py-3">
        <p className="caps">Round {example.round}</p>
        <p className="text-sm">
          <span style={{ color: a.color }}>{a.symbol}</span>{" "}
          <span className="text-ink-2">{r.name}</span>{" "}
          <span className={long ? "text-gain" : "text-loss"}>
            {long ? "▲ Long" : "▼ Short"}
          </span>
        </p>
      </header>
      <dl className="flex flex-1 flex-col px-5">
        {rows.map(([label, detail, value]) => (
          <div
            key={label}
            className="grid grid-cols-[6.5rem_1fr_auto] items-baseline gap-3 border-b border-line py-3 text-sm last:border-b-0"
          >
            <dt className="text-ink-3">{label}</dt>
            <dd className="text-ink-2">{detail}</dd>
            {value && (
              <dd
                className={`figure ${value.cents === undefined ? "text-ink-2" : tone(value.cents)}`}
              >
                {value.text}
              </dd>
            )}
          </div>
        ))}
      </dl>
      <footer className="flex items-baseline justify-between gap-3 border-t border-line-strong px-5 py-4">
        <p className="caps">Scored onchain</p>
        <p className={`figure text-2xl ${tone(result)}`}>{formatPnl(result)}</p>
      </footer>
    </article>
  );
}

export function Scoring() {
  return (
    <div className="flex flex-col gap-10">
      <div className="grid gap-4 xl:grid-cols-2">
        {EXAMPLES.map((example) => (
          <Ticket key={example.round} example={example} />
        ))}
      </div>
      <div>
        <h3 className="caps mb-3">Market events, rolled by VRF each round</h3>
        <table className="w-full text-left text-sm">
          <caption className="sr-only">
            Market events and how often they occur
          </caption>
          <thead className="sr-only">
            <tr>
              <th scope="col">Event</th>
              <th scope="col">Effect</th>
              <th scope="col">Chance</th>
            </tr>
          </thead>
          <tbody>
            {MARKET_EVENTS.map((e) => (
              <tr key={e.name} className="border-t border-line">
                <th scope="row" className="py-2.5 pr-4 font-medium text-ink">
                  {e.name}
                </th>
                <td className="py-2.5 pr-4 text-ink-2">{e.effect}</td>
                <td className="figure py-2.5 text-right text-ink-3">
                  {e.chance}%
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
