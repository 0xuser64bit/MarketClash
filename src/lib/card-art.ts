/**
 * Card artwork and metadata for every template (asset × rarity), generated from the rules
 * so the pictures always show the program's stats. `scripts/generate-cards.ts` writes them
 * to `public/cards/`, where the onchain metadata URI points (ADR 0008).
 */

import { ASSETS, RARITIES, asset, rarity } from "./rules";
import { SITE_URL } from "./site";

export const CARD_SYMBOL = "MCLASH";
export const CARD_BASE_URL = `${SITE_URL}/cards`;

/** `sol-common`: the file stem the program uses in the metadata URI. */
export function cardSlug(assetIndex: number, rarityIndex: number): string {
  return `${asset(assetIndex).symbol.toLowerCase()}-${rarity(rarityIndex).name.toLowerCase()}`;
}

export function cardImagePath(assetIndex: number, rarityIndex: number): string {
  return `/cards/${cardSlug(assetIndex, rarityIndex)}.svg`;
}

const escapeXml = (text: string) =>
  text.replace(
    /[<>&"']/g,
    (c) =>
      ({
        "<": "&lt;",
        ">": "&gt;",
        "&": "&amp;",
        '"': "&quot;",
        "'": "&apos;",
      })[c] ?? c,
  );

/** A deterministic zig-zag "price line" per asset, so each card has its own motif. */
function motif(assetIndex: number): string {
  let seed = (assetIndex + 1) * 2654435761;
  const next = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  const points: string[] = [];
  let y = 150;
  for (let i = 0; i <= 12; i += 1) {
    y = Math.min(200, Math.max(80, y + (next() - 0.45) * 40));
    points.push(`${24 + i * 21},${y.toFixed(1)}`);
  }
  return points.join(" ");
}

export function cardSvg(assetIndex: number, rarityIndex: number): string {
  const a = asset(assetIndex);
  const r = rarity(rarityIndex);
  const legendary = r.index === 3;
  const border = legendary ? "url(#foil)" : r.color;
  const stop = `$${(r.stopLossCents / 100).toLocaleString("en-US")}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 420" width="300" height="420" role="img" aria-label="${escapeXml(`${a.symbol} ${r.name} card`)}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#1b2130"/>
      <stop offset="1" stop-color="#0c0f16"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.5" cy="0.32" r="0.6">
      <stop offset="0" stop-color="${a.color}" stop-opacity="0.55"/>
      <stop offset="1" stop-color="${a.color}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="foil" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#fff3b0"/>
      <stop offset="0.35" stop-color="#ffcc33"/>
      <stop offset="0.65" stop-color="#ff8ad8"/>
      <stop offset="1" stop-color="#7cf3ff"/>
    </linearGradient>
  </defs>
  <rect x="4" y="4" width="292" height="412" rx="22" fill="url(#bg)" stroke="${border}" stroke-width="${legendary ? 6 : 4}"/>
  <rect x="16" y="16" width="268" height="224" rx="14" fill="url(#glow)"/>
  <polyline points="${motif(assetIndex)}" fill="none" stroke="${a.color}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" opacity="0.8"/>
  <text x="150" y="150" text-anchor="middle" font-family="ui-sans-serif, system-ui, sans-serif" font-size="64" font-weight="800" fill="#ffffff">${escapeXml(a.symbol)}</text>
  <text x="150" y="182" text-anchor="middle" font-family="ui-sans-serif, system-ui, sans-serif" font-size="16" fill="#c9cfdb">${escapeXml(a.name)}</text>
  <rect x="16" y="240" width="268" height="3" fill="${a.color}"/>
  <text x="28" y="282" font-family="ui-sans-serif, system-ui, sans-serif" font-size="14" fill="#8a93a6">LEVERAGE</text>
  <text x="272" y="282" text-anchor="end" font-family="ui-sans-serif, system-ui, sans-serif" font-size="22" font-weight="700" fill="#ffffff">${r.leverage}x</text>
  <text x="28" y="318" font-family="ui-sans-serif, system-ui, sans-serif" font-size="14" fill="#8a93a6">STOP-LOSS</text>
  <text x="272" y="318" text-anchor="end" font-family="ui-sans-serif, system-ui, sans-serif" font-size="22" font-weight="700" fill="#ffffff">${stop}</text>
  <text x="150" y="364" text-anchor="middle" font-family="ui-sans-serif, system-ui, sans-serif" font-size="18" font-weight="700" letter-spacing="3" fill="${legendary ? "#ffcc33" : r.color}">${r.name.toUpperCase()}</text>
  <text x="150" y="396" text-anchor="middle" font-family="ui-sans-serif, system-ui, sans-serif" font-size="11" letter-spacing="4" fill="#5d6679">MARKET CLASH</text>
</svg>
`;
}

export interface CardMetadata {
  readonly name: string;
  readonly symbol: string;
  readonly description: string;
  readonly image: string;
  readonly external_url: string;
  readonly attributes: readonly {
    trait_type: string;
    value: string | number;
  }[];
  readonly properties: {
    readonly category: "image";
    readonly files: readonly { uri: string; type: string }[];
  };
}

export function cardMetadata(
  assetIndex: number,
  rarityIndex: number,
  baseUrl = CARD_BASE_URL,
): CardMetadata {
  const a = asset(assetIndex);
  const r = rarity(rarityIndex);
  const base = baseUrl.replace(/\/+$/, "");
  const image = `${base}/${cardSlug(assetIndex, rarityIndex)}.svg`;
  return {
    name: `${a.symbol} ${r.name}`,
    symbol: CARD_SYMBOL,
    description: `A Market Clash card: trade ${a.name} (${a.symbol}) at ${r.leverage}x leverage with a $${(r.stopLossCents / 100).toLocaleString("en-US")} stop-loss in 1v1 price battles on Solana.`,
    image,
    external_url: base.replace(/\/cards$/, ""),
    attributes: [
      { trait_type: "Asset", value: a.symbol },
      { trait_type: "Rarity", value: r.name },
      { trait_type: "Leverage", value: r.leverage },
      { trait_type: "Stop-loss (USD)", value: r.stopLossCents / 100 },
    ],
    properties: {
      category: "image",
      files: [{ uri: image, type: "image/svg+xml" }],
    },
  };
}

/** Every template as `[slug, svg, metadata json]`, for the generator and its test. */
export function allCardFiles(
  baseUrl = CARD_BASE_URL,
): [string, string, string][] {
  return ASSETS.flatMap((a) =>
    RARITIES.map((r): [string, string, string] => [
      cardSlug(a.index, r.index),
      cardSvg(a.index, r.index),
      `${JSON.stringify(cardMetadata(a.index, r.index, baseUrl), null, 2)}\n`,
    ]),
  );
}
