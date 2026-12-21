import { CardImage } from "@/components/cards/card-image";
import { TiltCard } from "@/components/cards/tilt-card";
import { Button } from "@/components/ui/button";
import { REWARD_ODDS, asset, rarity } from "@/lib/rules";

/**
 * Where the winner's reward stands: `ready` to press (even while the result is still
 * returning to Solana), `finalizing` while the claim waits for that return, `claiming`
 * while the wallet signs and the mint confirms, `claimed` once the card exists.
 */
export type RewardStage = "ready" | "finalizing" | "claiming" | "claimed";

const BUTTON_LABEL: Record<Exclude<RewardStage, "claimed">, string> = {
  ready: "Claim reward card",
  finalizing: "Finalizing on Solana…",
  claiming: "Claiming…",
};

/** Printing grade per rarity, Common to Legendary, as in the card art. */
const ODDS_FILL = ["bg-line-strong", "bg-ink-3", "bg-ink", "bg-gold"] as const;

/**
 * The winner's reward: a sealed card with its odds and one claim button, which turns into
 * the minted card once the claim lands.
 */
export function RewardClaim({
  stage,
  returning,
  card,
  onClaim,
  note,
  children,
}: {
  stage: RewardStage;
  /** True while the final state is still on its way back to Solana. */
  returning: boolean;
  /** The minted card, once known. */
  card?: { readonly asset: number; readonly rarity: number } | null;
  onClaim: () => void;
  /** The signing note shown under the button. */
  note?: React.ReactNode;
  /** Links shown once the card is claimed. */
  children?: React.ReactNode;
}) {
  const claimed = stage === "claimed";
  const minted = claimed && card ? card : null;
  return (
    <section
      aria-label="Reward card"
      className="flex flex-col gap-5 rounded-sm border border-gold/45 bg-paper-bright p-4 sm:p-5"
    >
      <div className="flex items-center gap-5">
        {minted ? (
          <div className="relative w-28 shrink-0">
            <span
              aria-hidden
              className="absolute -inset-2 animate-halo rounded-[14px] border-2 border-gold"
            />
            <TiltCard>
              <CardImage
                assetIndex={minted.asset}
                rarityIndex={minted.rarity}
                width={112}
                className="w-full animate-reward-pop rounded-card shadow-card"
              />
            </TiltCard>
          </div>
        ) : (
          <SealedCard />
        )}
        <div className="flex min-w-0 flex-col gap-1">
          <p className="caps text-gold">
            {claimed ? "Reward minted" : "Reward unlocked"}
          </p>
          <h3 className="font-serif text-2xl leading-tight">
            {minted
              ? `${asset(minted.asset).symbol} ${rarity(minted.rarity).name}`
              : claimed
                ? "Your reward card"
                : "One sealed card"}
          </h3>
          <p className="text-sm leading-relaxed text-ink-2">
            {minted
              ? `${rarity(minted.rarity).leverage}× leverage. It is in your collection.`
              : claimed
                ? "It is in your collection."
                : "Its asset and rarity are drawn from this match’s VRF seed."}
          </p>
        </div>
      </div>

      {!claimed && (
        <>
          <Odds />
          <div className="flex flex-col gap-2">
            <Button
              size="lg"
              className="w-full"
              onClick={onClaim}
              disabled={stage !== "ready"}
            >
              {BUTTON_LABEL[stage]}
            </Button>
            <p
              aria-live="polite"
              className="text-xs leading-relaxed text-ink-3"
            >
              {stage === "finalizing"
                ? "The result is landing on Solana. Your wallet opens the moment it does."
                : stage === "claiming"
                  ? "Approve in your wallet. The card is minted as soon as it confirms."
                  : returning
                    ? "The result is returning to Solana. You can claim now."
                    : "The result is on Solana."}
            </p>
          </div>
          {note}
        </>
      )}
      {claimed && children}
    </section>
  );
}

/** The back of an unminted card: paper, a gold inner rule and a question mark. */
function SealedCard() {
  return (
    <div
      aria-hidden
      className="flex aspect-[5/7] w-24 shrink-0 items-center justify-center rounded-card border border-line-strong bg-paper p-1.5 shadow-card"
    >
      <div className="flex size-full items-center justify-center rounded-[6px] border border-gold/45 bg-[repeating-linear-gradient(135deg,transparent_0_6px,rgb(143_98_16/0.07)_6px_7px)]">
        <span className="font-serif text-4xl text-gold">?</span>
      </div>
    </div>
  );
}

/** Reward odds as one bar split by rarity, with the figures underneath. */
function Odds() {
  return (
    <figure className="flex flex-col gap-2">
      <div aria-hidden className="flex h-1.5 overflow-hidden rounded-xs">
        {REWARD_ODDS.map((odds, i) => (
          <span
            key={i}
            className={ODDS_FILL[i]}
            style={{ width: `${odds}%` }}
          />
        ))}
      </div>
      <figcaption>
        <dl className="grid grid-cols-4 gap-2 text-xs">
          {REWARD_ODDS.map((odds, i) => (
            <div key={i} className="flex flex-col">
              <dt className={i === 3 ? "text-gold" : "text-ink-3"}>
                {rarity(i).name}
              </dt>
              <dd className="figure text-ink-2">{odds}%</dd>
            </div>
          ))}
        </dl>
      </figcaption>
    </figure>
  );
}
