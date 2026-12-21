import Image from "next/image";
import { cardImagePath } from "@/lib/card-art";
import { asset, rarity } from "@/lib/rules";

/**
 * The printed card for a template; `alt` names the asset, grade and leverage.
 *
 * Cards are the first thing a player looks for, and the art is small vector files, so
 * they load eagerly everywhere: a lazy card that arrives as a blank paper box on the
 * way into view is worse than one extra request. The paper fill under the image keeps
 * the slot looking like stock even before the SVG decodes.
 */
export function CardImage({
  assetIndex,
  rarityIndex,
  width,
  className = "",
  decorative = false,
  preload = false,
}: {
  assetIndex: number;
  rarityIndex: number;
  width: number;
  className?: string;
  /** True when the card is named by text next to it. */
  decorative?: boolean;
  /** Preload as an above-the-fold image (first screen only). */
  preload?: boolean;
}) {
  const a = asset(assetIndex);
  const r = rarity(rarityIndex);
  return (
    <Image
      src={cardImagePath(assetIndex, rarityIndex)}
      alt={
        decorative ? "" : `${a.symbol} ${r.name} card, ${r.leverage}× leverage`
      }
      width={width}
      height={Math.round(width * 1.4)}
      unoptimized
      loading="eager"
      fetchPriority={preload ? "high" : "auto"}
      preload={preload}
      decoding="async"
      draggable={false}
      className={`h-auto select-none bg-paper ${className}`}
    />
  );
}
