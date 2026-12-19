import { CardImage } from "./card-image";

/** A card's artwork with its serial underneath when known. */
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
  const width = size === "sm" ? 108 : size === "lg" ? 220 : 160;
  return (
    <figure className="flex flex-col gap-2">
      <CardImage
        assetIndex={assetIndex}
        rarityIndex={rarityIndex}
        width={width}
        className="w-full rounded-card shadow-card"
      />
      {serial !== undefined && (
        <figcaption className="figure text-xs text-ink-3">
          No. {serial.toString().padStart(4, "0")}
        </figcaption>
      )}
    </figure>
  );
}
