import { CardImage } from "@/components/cards/card-image";

/** [asset, rarity, placement]: a loadout of three, dealt as a hand. */
const HAND = [
  [1, 2, "-translate-x-[58%] rotate-[-9deg] translate-y-5"],
  [2, 1, "translate-x-[58%] rotate-[9deg] translate-y-5"],
  [0, 3, ""],
] as const;

/** Three cards fanned like a hand, because a player brings exactly three. */
export function Hand() {
  return (
    <div
      aria-hidden
      className="relative mx-auto grid h-[20rem] w-full max-w-[30rem] place-items-center sm:h-[26rem]"
    >
      {HAND.map(([assetIndex, rarityIndex, placement], i) => (
        <div
          key={`${assetIndex}-${rarityIndex}`}
          className={`absolute w-[38%] origin-bottom motion-safe:animate-deal ${placement}`}
          style={{ animationDelay: `${120 + i * 110}ms` }}
        >
          <CardImage
            assetIndex={assetIndex}
            rarityIndex={rarityIndex}
            width={220}
            decorative
            className="w-full rounded-card shadow-card"
          />
        </div>
      ))}
    </div>
  );
}
