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
    expect(svg).toContain(">30×<");
    expect(svg).toContain(">$350<");
    const meta = cardMetadata(2, 1, "https://example.com/cards/");
    expect(meta.image).toBe("https://example.com/cards/eth-rare.svg");
    expect(meta.attributes).toContainEqual({
      trait_type: "Leverage",
      value: 30,
    });
    expect(meta.symbol).toBe("MCLASH");
  });

  it("prints rarity as a grade: more rules and rosette layers, gold foil for Legendary", () => {
    // Rosette layers are the closed paths ("…Z"); the pips close with a lowercase "z".
    const layers = (svg: string) =>
      svg.match(/<path d="M[^"]*Z"/g)?.length ?? 0;
    const reeded = (svg: string) => svg.includes('stroke-dasharray="0.7 1.6"');
    const [common, rare, epic, legendary] = [0, 1, 2, 3].map((r) =>
      cardSvg(0, r),
    ) as [string, string, string, string];
    expect([common, rare, epic, legendary].map(layers)).toEqual([1, 2, 3, 4]);
    expect([common, rare, epic, legendary].map(reeded)).toEqual([
      false,
      false,
      true,
      true,
    ]);
    expect(common).not.toContain("url(#foil)");
    expect(epic).not.toContain("url(#foil)");
    expect(legendary.match(/url\(#foil\)/g)?.length).toBeGreaterThanOrEqual(3);
  });

  it("fills one diamond per rarity step", () => {
    for (const r of RARITIES) {
      const svg = cardSvg(1, r.index);
      const diamonds =
        svg.match(/<path d="M[\d.]+ [\d.]+l3\.5[^"]*" fill="([^"]+)"/g) ?? [];
      expect(diamonds).toHaveLength(4);
      expect(diamonds.filter((d) => !d.includes('fill="none"'))).toHaveLength(
        r.index + 1,
      );
    }
  });

  it("prints each asset in its own ink", () => {
    for (const a of ASSETS) {
      const svg = cardSvg(a.index, 0);
      expect(svg).toContain(`fill="${a.ink}"`);
      expect(svg).toContain(`>${a.symbol}<`);
    }
  });

  it("matches the committed files in public/cards (run pnpm cards:generate)", () => {
    const dir = join(import.meta.dirname, "..", "..", "public", "cards");
    for (const [slug, svg, json] of allCardFiles()) {
      expect(readFileSync(join(dir, `${slug}.svg`), "utf8")).toBe(svg);
      expect(readFileSync(join(dir, `${slug}.json`), "utf8")).toBe(json);
    }
  });
});
