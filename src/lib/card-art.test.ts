// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  allCardFiles,
  cardImagePath,
  cardMetadata,
  cardSlug,
  cardSvg,
} from "./card-art";
import { ASSETS, RARITIES } from "./rules";

describe("card art", () => {
  it("names files the way the program builds metadata URIs", () => {
    expect(cardSlug(0, 3)).toBe("sol-legendary");
    expect(cardSlug(3, 2)).toBe("bonk-epic");
    expect(cardImagePath(1, 0)).toBe("/cards/btc-common.svg");
  });

  it("covers every template exactly once", () => {
    const slugs = allCardFiles().map(([slug]) => slug);
    expect(slugs).toHaveLength(ASSETS.length * RARITIES.length);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it("shows the rarity's stats on the card and in the metadata", () => {
    const svg = cardSvg(2, 1);
    expect(svg).toContain(">ETH<");
    expect(svg).toContain(">30x<");
    expect(svg).toContain(">$350<");
    const meta = cardMetadata(2, 1, "https://example.com/cards/");
    expect(meta.image).toBe("https://example.com/cards/eth-rare.svg");
    expect(meta.attributes).toContainEqual({
      trait_type: "Leverage",
      value: 30,
    });
    expect(meta.symbol).toBe("MCLASH");
  });

  it("matches the committed files in public/cards (run pnpm cards:generate)", () => {
    const dir = join(import.meta.dirname, "..", "..", "public", "cards");
    for (const [slug, svg, json] of allCardFiles()) {
      expect(readFileSync(join(dir, `${slug}.svg`), "utf8")).toBe(svg);
      expect(readFileSync(join(dir, `${slug}.json`), "utf8")).toBe(json);
    }
  });
});
