import Image from "next/image";
import { cardImagePath } from "@/lib/card-art";
import { asset, rarity } from "@/lib/rules";

/** The printed card for a template; `alt` names the asset, grade and leverage. */
export function CardImage({
  assetIndex,
  rarityIndex,
  width,
  className = "",
  decorative = false,
}: {
  assetIndex: number;
  rarityIndex: number;
  width: number;
  className?: string;
  /** True when the card is named by text next to it. */
  decorative?: boolean;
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
      draggable={false}
      className={`h-auto select-none ${className}`}
    />
  );
}
