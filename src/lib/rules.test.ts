import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  ASSETS,
  DIRECTION_LONG,
  DIRECTION_SHORT,
  RARITIES,
  RULES,
  cardName,
  formatPnl,
  formatPrice,
  movePpm,
  positionPnlCents,
  ratingDelta,
} from "./rules";

const programSrc = join(process.cwd(), "anchor/programs/market-clash/src");
const read = (file: string) => readFileSync(join(programSrc, file), "utf8");

function rustConst(source: string, name: string): number {
  const match = new RegExp(`pub const ${name}: [a-z0-9]+ = (-?[0-9_]+);`).exec(
    source,
  );
  if (!match?.[1]) throw new Error(`${name} not found in program source`);
  return Number(match[1].replaceAll("_", ""));
}

describe("rules mirror the program", () => {
  const constants = read("constants.rs");

  it.each([
    ["COMMIT_SECS", RULES.commitSecs],
    ["REVEAL_SECS", RULES.revealSecs],
    ["SEED_RETRY_SECS", RULES.seedRetrySecs],
    ["SEED_VOID_SECS", RULES.seedVoidSecs],
    ["END_GRACE_SECS", RULES.endGraceSecs],
    ["STALL_VOID_SECS", RULES.stallVoidSecs],
    ["MIN_WINDOW_SECS", RULES.minWindowSecs],
    ["MAX_WINDOW_SECS", RULES.maxWindowSecs],
    ["MIN_STAKE_LAMPORTS", RULES.minStakeLamports],
    ["MAX_STAKE_LAMPORTS", RULES.maxStakeLamports],
    ["MAX_PRICE_AGE_SECS", RULES.maxPriceAgeSecs],
    ["FORFEIT_PNL_CENTS", RULES.forfeitPnlCents],
    ["STARTING_RATING", RULES.startingRating],
  ])("%s", (name, value) => {
    expect(rustConst(constants, name)).toBe(value);
  });

  it("uses the program's feeds in asset order", () => {
    const assets = read("game/assets.rs");
    const feeds = [
      ...assets.matchAll(/feed: pubkey!\("([1-9A-HJ-NP-Za-km-z]+)"\)/g),
    ].map((m) => m[1]);
    expect(feeds).toEqual(ASSETS.map((a) => a.feed));
  });

  it("uses the program's rarity table", () => {
    const cards = read("game/cards.rs");
    const leverage = [...cards.matchAll(/leverage: (\d+),/g)].map((m) =>
      Number(m[1]),
    );
    const stops = [...cards.matchAll(/stop_loss_cents: ([0-9_]+),/g)].map((m) =>
      Number(m[1]?.replaceAll("_", "")),
    );
    expect(leverage).toEqual(RARITIES.map((r) => r.leverage));
    expect(stops).toEqual(RARITIES.map((r) => r.stopLossCents));
  });

  it("uses the program's take-profit cap", () => {
    expect(rustConst(read("game/scoring.rs"), "TAKE_PROFIT_CENTS")).toBe(
      RULES.takeProfitCents,
    );
  });
});

describe("scoring matches the program's unit tests", () => {
  it("mirrors long and short", () => {
    expect(positionPnlCents(DIRECTION_LONG, 1_000_000n, 1_000_200n, 0, 0)).toBe(
      4_000,
    );
    expect(
      positionPnlCents(DIRECTION_SHORT, 1_000_000n, 1_000_200n, 0, 0),
    ).toBe(-4_000);
  });

  it("applies events to their side only", () => {
    const up = (direction: 0 | 1, event: number) =>
      positionPnlCents(direction, 1_000_000n, 1_000_100n, 0, event);
    expect(up(DIRECTION_LONG, 1)).toBe(4_000);
    expect(up(DIRECTION_SHORT, 1)).toBe(-2_000);
    expect(up(DIRECTION_LONG, 2)).toBe(2_000);
    expect(up(DIRECTION_SHORT, 4)).toBe(-1_000);
    expect(up(DIRECTION_LONG, 4)).toBe(2_000);
  });

  it("caps losses at the stop and gains at take-profit", () => {
    expect(positionPnlCents(DIRECTION_LONG, 1_000_000n, 900_000n, 0, 0)).toBe(
      -40_000,
    );
    expect(
      positionPnlCents(DIRECTION_SHORT, 1_000_000n, 1_000_700n, 0, 3),
    ).toBe(-28_000);
    expect(
      positionPnlCents(DIRECTION_LONG, 1n, 9_223_372_036_854_775_807n, 3, 3),
    ).toBe(RULES.takeProfitCents);
  });

  it("scores unavailable prices flat", () => {
    expect(movePpm(0n, 10n)).toBeNull();
    expect(positionPnlCents(DIRECTION_LONG, 0n, 10n, 0, 3)).toBe(0);
  });

  it("bounds the rating delta", () => {
    expect(ratingDelta(1000, 1000)).toBe(16);
    expect(ratingDelta(1000, 2000)).toBe(32);
    expect(ratingDelta(2000, 1000)).toBe(4);
  });
});

describe("formatting", () => {
  it("names cards like their metadata", () => {
    expect(cardName(3, 2, 7)).toBe("BONK Epic #7");
  });

  it("formats PnL with a sign", () => {
    expect(formatPnl(123_456)).toBe("+$1,234.56");
    expect(formatPnl(-50_000)).toBe("−$500.00");
    expect(formatPnl(0)).toBe("$0.00");
  });

  it("formats prices by magnitude", () => {
    expect(formatPrice(45_804.42)).toBe("$45,804.42");
    expect(formatPrice(0.0000019759)).toBe("$0.00000198");
    expect(formatPrice(0)).toBe("—");
  });
});

describe("asset colours", () => {
  const linear = (hex: string) => {
    const [r, g, b] = (hex.slice(1).match(/../g) ?? []).map(
      (c) => Number.parseInt(c, 16) / 255,
    ) as [number, number, number];
    return [r, g, b].map((v) =>
      v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4,
    ) as [number, number, number];
  };
  const luminance = (hex: string) => {
    const [r, g, b] = linear(hex);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a: string, b: string) => {
    const [light, dark] = [luminance(a), luminance(b)].sort(
      (x, y) => y - x,
    ) as [number, number];
    return (light + 0.05) / (dark + 0.05);
  };

  it("keeps each asset readable on the white desk and its printing ink darker", () => {
    for (const a of ASSETS) {
      expect(a.color).toMatch(/^#[0-9a-f]{6}$/);
      expect(a.ink).toMatch(/^#[0-9a-f]{6}$/);
      expect(luminance(a.ink)).toBeLessThan(luminance(a.color));
      expect(contrast(a.color, "#ffffff")).toBeGreaterThanOrEqual(4.5);
      expect(contrast(a.ink, "#f1eadb")).toBeGreaterThanOrEqual(4.5);
    }
    expect(new Set(ASSETS.map((a) => a.color)).size).toBe(ASSETS.length);
  });

  it("ranks rarities from muted ink to full black", () => {
    const steps = RARITIES.slice(0, 3).map((r) => luminance(r.color));
    expect(steps).toEqual([...steps].sort((x, y) => y - x));
  });
});
