import { CardImage } from "@/components/cards/card-image";
import { TiltCard } from "@/components/cards/tilt-card";
import { RARITIES, REWARD_ODDS } from "@/lib/rules";

const SPECIMEN_ASSET = 0;

/** The same position in all four grades, like a banknote specimen sheet. */
export function Specimens() {
  return (
    <ul className="grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-4">
      {RARITIES.map((r) => (
        <li key={r.name} className="flex flex-col gap-4">
          <TiltCard>
            <CardImage
              assetIndex={SPECIMEN_ASSET}
              rarityIndex={r.index}
              width={200}
              className="w-full rounded-card shadow-card"
            />
          </TiltCard>
          <dl className="flex flex-col text-sm">
            <div className="flex items-baseline justify-between border-b border-line pb-2">
              <dt className="sr-only">Grade</dt>
              <dd
                className="text-xs font-semibold tracking-[0.12em] uppercase"
                style={{ color: r.color }}
              >
                {r.name}
              </dd>
            </div>
            {(
              [
                ["Leverage", `${r.leverage}×`],
                [
                  "Stop-loss",
                  `$${(r.stopLossCents / 100).toLocaleString("en-US")}`,
                ],
                ["Reward odds", `${REWARD_ODDS[r.index]}%`],
              ] as const
            ).map(([label, value]) => (
              <div
                key={label}
                className="flex items-baseline justify-between gap-3 border-b border-line py-2"
              >
                <dt className="text-ink-3">{label}</dt>
                <dd className="figure text-ink">{value}</dd>
              </div>
            ))}
          </dl>
        </li>
      ))}
    </ul>
  );
}
