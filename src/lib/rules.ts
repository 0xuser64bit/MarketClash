/**
 * Market Clash rules mirrored from the onchain program (anchor/programs/market-clash/src).
 * Framework-free so the UI, the Phaser runtime and the chain client share one copy.
 * The program is authoritative: these values only drive previews, labels and timers.
 * `rules.test.ts` pins them to the program's constants and scoring examples.
 */

export interface AssetInfo {
  readonly index: number;
  readonly symbol: string;
  readonly name: string;
  /** MagicBlock pricing-oracle PDA for the Pyth Lazer feed (base58). */
  readonly feed: string;
  readonly lazerId: number;
  /** Price = raw * 10^exponent. */
  readonly exponent: number;
  /** The asset's colour on the light desk: chart lines, tickers, labels. */
  readonly color: string;
  /** The same hue as a printing ink: the card's engraving on paper. */
  readonly ink: string;
}

export const ASSETS: readonly AssetInfo[] = [
  {
    index: 0,
    symbol: "SOL",
    name: "Solana",
    feed: "ENYwebBThHzmzwPLAQvCucUTsjyfBSZdD9ViXksS4jPu",
    lazerId: 6,
    exponent: -8,
    color: "#6b4bc9",
    ink: "#452b8f",
  },
  {
    index: 1,
    symbol: "BTC",
    name: "Bitcoin",
    feed: "71wtTRDY8Gxgw56bXFt2oc6qeAbTxzStdNiC425Z51sr",
    lazerId: 1,
    exponent: -8,
    color: "#a8550a",
    ink: "#7a3d07",
  },
  {
    index: 2,
    symbol: "ETH",
    name: "Ethereum",
    feed: "5vaYr1hpv8yrSpu8w3K95x22byYxUJCCNCSYJtqVWPvG",
    lazerId: 2,
    exponent: -8,
    color: "#466280",
    ink: "#2f455e",
  },
  {
    index: 3,
    symbol: "BONK",
    name: "Bonk",
    feed: "4WWpu2fva3uZjmZS95fezYFfoydmYi3PU7ApnqG9cYss",
    lazerId: 9,
    exponent: -10,
    color: "#7d6400",
    ink: "#5c4900",
  },
  {
    index: 4,
    symbol: "WIF",
    name: "dogwifhat",
    feed: "Cy6KSY9DCcJ5HiKL3H4ir6XiSC1PczCCJj7LEe9Y8A7x",
    lazerId: 10,
    exponent: -8,
    color: "#a03a7c",
    ink: "#78295b",
  },
  {
    index: 5,
    symbol: "JUP",
    name: "Jupiter",
    feed: "G2kZYbT2e2qig54RH8FY6G5ihq1QsxTZsNVuAZMV7AW2",
    lazerId: 92,
    exponent: -8,
    color: "#0f6b7e",
    ink: "#0a4c5a",
  },
];

export interface RarityInfo {
  readonly index: number;
  readonly name: "Common" | "Rare" | "Epic" | "Legendary";
  readonly leverage: number;
  readonly stopLossCents: number;
  /** Rarity is a printing grade, not a hue: stronger ink, then gold for Legendary. */
  readonly color: string;
}

export const RARITIES: readonly RarityInfo[] = [
  {
    index: 0,
    name: "Common",
    leverage: 20,
    stopLossCents: 40_000,
    color: "#6f6a60",
  },
  {
    index: 1,
    name: "Rare",
    leverage: 30,
    stopLossCents: 35_000,
    color: "#4e4942",
  },
  {
    index: 2,
    name: "Epic",
    leverage: 40,
    stopLossCents: 30_000,
    color: "#1b1915",
  },
  {
    index: 3,
    name: "Legendary",
    leverage: 50,
    stopLossCents: 25_000,
    color: "#8f6210",
  },
];

/** Reward-card odds, in percent, by rarity index. */
export const REWARD_ODDS = [50, 30, 15, 5] as const;

export const DIRECTION_LONG = 0;
export const DIRECTION_SHORT = 1;
export type Direction = typeof DIRECTION_LONG | typeof DIRECTION_SHORT;

export interface MarketEventInfo {
  readonly index: number;
  readonly name: string;
  readonly effect: string;
  readonly chance: number;
}

export const MARKET_EVENTS: readonly MarketEventInfo[] = [
  { index: 0, name: "Calm", effect: "No modifier.", chance: 30 },
  { index: 1, name: "Bull Run", effect: "Long gains ×2.", chance: 18 },
  { index: 2, name: "Bear Raid", effect: "Short gains ×2.", chance: 18 },
  {
    index: 3,
    name: "Volatility Storm",
    effect: "Every result ×2 (stop-loss still applies).",
    chance: 18,
  },
  { index: 4, name: "Safe Haven", effect: "Losses halved.", chance: 16 },
];

/** Timers and limits, in seconds unless noted (constants.rs). */
export const RULES = {
  loadoutSize: 3,
  rounds: 3,
  commitSecs: 30,
  revealSecs: 20,
  seedRetrySecs: 15,
  seedVoidSecs: 120,
  endGraceSecs: 10,
  stallVoidSecs: 300,
  minWindowSecs: 10,
  maxWindowSecs: 60,
  defaultWindowSecs: 20,
  minStakeLamports: 10_000_000,
  maxStakeLamports: 1_000_000_000,
  maxPriceAgeSecs: 10,
  forfeitPnlCents: -50_000,
  takeProfitCents: 1_000_000,
  startingRating: 1_000,
  marginCents: 1_000_000,
} as const;

export function asset(index: number): AssetInfo {
  const found = ASSETS[index];
  if (!found) throw new RangeError(`Unknown asset ${index}`);
  return found;
}

export function rarity(index: number): RarityInfo {
  const found = RARITIES[index];
  if (!found) throw new RangeError(`Unknown rarity ${index}`);
  return found;
}

export function marketEvent(index: number): MarketEventInfo {
  return MARKET_EVENTS[index] ?? (MARKET_EVENTS[0] as MarketEventInfo);
}

/** `"SOL Common #12"`, as stored in the card's Token-2022 metadata. */
export function cardName(
  assetIndex: number,
  rarityIndex: number,
  serial: bigint | number,
): string {
  return `${asset(assetIndex).symbol} ${rarity(rarityIndex).name} #${serial}`;
}

/** Signed price move in parts per million, or null if either price is unavailable. */
export function movePpm(start: bigint, end: bigint): bigint | null {
  if (start <= 0n || end <= 0n) return null;
  return ((end - start) * 1_000_000n) / start;
}

/**
 * PnL in cents for one revealed position, exactly as the program computes it:
 * move (ppm) × leverage, then the market event, then the stop-loss and take-profit caps.
 */
export function positionPnlCents(
  direction: Direction,
  start: bigint,
  end: bigint,
  rarityIndex: number,
  eventIndex: number,
): number {
  const stats = rarity(rarityIndex);
  const moved = movePpm(start, end) ?? 0n;
  const signed = direction === DIRECTION_LONG ? moved : -moved;
  let pnl = signed * BigInt(stats.leverage);
  switch (eventIndex) {
    case 1:
      if (direction === DIRECTION_LONG && pnl > 0n) pnl *= 2n;
      break;
    case 2:
      if (direction === DIRECTION_SHORT && pnl > 0n) pnl *= 2n;
      break;
    case 3:
      pnl *= 2n;
      break;
    case 4:
      // Rust integer division truncates toward zero, as BigInt division does.
      if (pnl < 0n) pnl /= 2n;
      break;
    default:
      break;
  }
  const floor = BigInt(-stats.stopLossCents);
  const ceiling = BigInt(RULES.takeProfitCents);
  if (pnl < floor) pnl = floor;
  if (pnl > ceiling) pnl = ceiling;
  return Number(pnl);
}

/** Price from a raw oracle integer, as a float for display only. */
export function displayPrice(raw: bigint, exponent: number): number {
  return Number(raw) * 10 ** exponent;
}

/** `$1,234.56` style formatting of a cents amount, with an explicit sign. */
export function formatPnl(cents: number): string {
  const sign = cents > 0 ? "+" : cents < 0 ? "−" : "";
  const dollars = Math.abs(cents) / 100;
  return `${sign}$${dollars.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/** Price formatted with precision suited to its magnitude (BONK needs many decimals). */
export function formatPrice(price: number): string {
  if (!Number.isFinite(price) || price <= 0) return "—";
  const digits = price >= 1000 ? 2 : price >= 1 ? 3 : price >= 0.01 ? 5 : 8;
  return `$${price.toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}`;
}

export function ratingDelta(winnerRating: number, loserRating: number): number {
  const diff = loserRating - winnerRating;
  return Math.min(32, Math.max(4, 16 + Math.trunc(diff / 25)));
}
