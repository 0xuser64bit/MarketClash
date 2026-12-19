import Image from "next/image";
import { cardImagePath } from "@/lib/card-art";
import { asset, rarity } from "@/lib/rules";

/** A card's artwork with an accessible name; `serial` is shown when known. */
export function CardTile({
  assetIndex,
  rarityIndex,
  serial,
  size = "md",
}: {
  assetIndex: number;
  rarityIndex: number;
  serial?: bigint | number;
  size?: "sm" | "md" | "lg";
}) {
  const a = asset(assetIndex);
  const r = rarity(rarityIndex);
  const width = size === "sm" ? 84 : size === "lg" ? 200 : 132;
  return (
    <figure className="flex flex-col items-center gap-1">
      <Image
        src={cardImagePath(assetIndex, rarityIndex)}
        alt={`${a.symbol} ${r.name} card, ${r.leverage}x leverage`}
        width={width}
        height={Math.round(width * 1.4)}
        unoptimized
        className="h-auto select-none"
        draggable={false}
      />
      {serial !== undefined && (
        <figcaption className="font-mono text-xs text-foreground/50">
          #{serial.toString()}
        </figcaption>
      )}
    </figure>
  );
}
