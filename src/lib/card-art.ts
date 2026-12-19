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

/** Paper, its edge and the two neutral inks every card is printed with. */
export const CARD_PAPER = {
  paper: "#f1eadb",
  edge: "#d6cbb3",
  ink: "#1b1915",
  muted: "#6d665a",
  gold: "#a9802a",
} as const;

const SERIF =
  "'Iowan Old Style', 'Palatino Linotype', Palatino, 'URW Palladio L', 'Book Antiqua', Georgia, serif";
const SANS = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";

/**
 * Hypotrochoid parameters per asset: a guilloché rosette is the asset's fingerprint on
 * the card, the way security engraving identifies a banknote. `R / gcd(R, r)` lobes.
 */
const ROSETTES: readonly (readonly [R: number, r: number, d: number])[] = [
  [7, 3, 2.4],
  [8, 3, 2.6],
  [9, 4, 3.1],
  [10, 3, 2.2],
  [11, 4, 3.2],
  [12, 5, 3.6],
];

const gcd = (x: number, y: number): number => (y === 0 ? x : gcd(y, x % y));
const num = (n: number) => (Math.abs(n) < 0.05 ? "0" : n.toFixed(1));

/**
 * One rosette layer as a closed path around (cx, cy), `radius` across. Each layer of a
 * card turns and breathes a little so the lines interleave like engraving.
 */
function rosettePath(
  assetIndex: number,
  layer: number,
  cx: number,
  cy: number,
  radius: number,
): string {
  const [R, r, d0] = ROSETTES[assetIndex] ?? [7, 3, 2.4];
  const d = d0 * (1 - layer * 0.12);
  const turns = r / gcd(R, r);
  const steps = 180 * turns;
  const scale = radius / (R - r + d);
  const turn = (layer * Math.PI) / (R * 2);
  const parts: string[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = (i / steps) * 2 * Math.PI * turns;
    const x0 = (R - r) * Math.cos(t) + d * Math.cos(((R - r) / r) * t);
    const y0 = (R - r) * Math.sin(t) - d * Math.sin(((R - r) / r) * t);
    const x = cx + scale * (x0 * Math.cos(turn) - y0 * Math.sin(turn));
    const y = cy + scale * (x0 * Math.sin(turn) + y0 * Math.cos(turn));
    parts.push(`${i === 0 ? "M" : "L"}${num(x)} ${num(y)}`);
  }
  return `${parts.join("")}Z`;
}

/** Four diamonds, filled up to the rarity: the grade reads without colour. */
function pips(
  rarityIndex: number,
  cx: number,
  cy: number,
  fill: string,
): string {
  return [0, 1, 2, 3]
    .map((i) => {
      const x = cx + (i - 1.5) * 11;
      const on = i <= rarityIndex;
      return `<path d="M${num(x)} ${cy - 3.5}l3.5 3.5-3.5 3.5-3.5-3.5z" fill="${on ? fill : "none"}" stroke="${fill}" stroke-width="0.8"/>`;
    })
    .join("");
}

/** The corner index, like a playing card's: leverage over the asset's symbol. */
function cornerIndex(leverage: number, symbol: string, ink: string): string {
  return `<text x="27" y="44" font-family="${SERIF}" font-size="21" fill="${ink}">${leverage}×</text>
    <text x="28" y="57" font-family="${SANS}" font-size="7.5" font-weight="600" letter-spacing="1.4" fill="${CARD_PAPER.muted}">${escapeXml(symbol)}</text>`;
}

/**
 * A card as an engraved certificate. Rarity is the printing grade: Common is one ink and
 * one rule; Rare adds a second rule and a rosette layer; Epic adds a reeded band and a
 * third layer; Legendary prints its frame and a fourth layer in gold foil.
 */
export function cardSvg(assetIndex: number, rarityIndex: number): string {
  const a = asset(assetIndex);
  const r = rarity(rarityIndex);
  const legendary = r.index === 3;
  const frame = legendary ? "url(#foil)" : a.ink;
  const mark = legendary ? CARD_PAPER.gold : a.ink;
  const stop = `$${(r.stopLossCents / 100).toLocaleString("en-US")}`;
  const symbolSize = a.symbol.length > 3 ? 42 : 52;
  const cx = 150;
  const cy = 158;
  const layers = Array.from({ length: r.index + 1 }, (_, layer) =>
    rosettePath(a.index, layer, cx, cy, 92 - layer * 4),
  );
  const rare = r.index >= 1;
  const epic = r.index >= 2;
  const bearer = `ENTITLES THE BEARER TO ONE POSITION IN ${a.name.toUpperCase()} AT ${r.leverage}× LEVERAGE`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 420" width="300" height="420" role="img" aria-label="${escapeXml(`${a.symbol} ${r.name} card, ${r.leverage}× leverage`)}">
  ${
    legendary
      ? `<defs>
    <linearGradient id="foil" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#8f6a1f"/>
      <stop offset="0.45" stop-color="#d9b968"/>
      <stop offset="1" stop-color="#8f6a1f"/>
    </linearGradient>
  </defs>
  `
      : ""
  }<rect x="1.5" y="1.5" width="297" height="417" rx="14" fill="${CARD_PAPER.paper}" stroke="${CARD_PAPER.edge}"/>
  <rect x="12" y="12" width="276" height="396" rx="7" fill="none" stroke="${frame}" stroke-width="${legendary ? 2 : 1.2}"/>
  ${epic ? `<rect x="15" y="15" width="270" height="390" rx="5" fill="none" stroke="${frame}" stroke-width="3.5" stroke-dasharray="0.7 1.6"/>\n  ` : ""}${rare ? `<rect x="${epic ? 18.5 : 16}" y="${epic ? 18.5 : 16}" width="${epic ? 263 : 268}" height="${epic ? 383 : 388}" rx="4" fill="none" stroke="${frame}" stroke-width="0.6"/>\n  ` : ""}<text x="${cx}" y="36" text-anchor="middle" font-family="${SANS}" font-size="7" font-weight="600" letter-spacing="3" fill="${CARD_PAPER.muted}">MARKET CLASH</text>
  ${cornerIndex(r.leverage, a.symbol, mark)}
  <g transform="rotate(180 150 210)">${cornerIndex(r.leverage, a.symbol, mark)}</g>
  <circle cx="${cx}" cy="${cy}" r="97" fill="none" stroke="${a.ink}" stroke-width="0.5" opacity="0.7"/>
  <g fill="none" stroke-width="0.7" opacity="0.8">
    ${layers.map((d, layer) => `<path d="${d}" stroke="${legendary && layer === 3 ? "url(#foil)" : a.ink}"/>`).join("\n    ")}
  </g>
  <ellipse cx="${cx}" cy="${cy}" rx="72" ry="44" fill="${CARD_PAPER.paper}" stroke="${frame}" stroke-width="0.6"/>
  <ellipse cx="${cx}" cy="${cy}" rx="67" ry="39" fill="${a.ink}"/>
  <ellipse cx="${cx}" cy="${cy}" rx="63" ry="35" fill="none" stroke="${CARD_PAPER.paper}" stroke-width="0.5" opacity="0.7"/>
  <text x="${cx}" y="${cy + Math.round(symbolSize * 0.35)}" text-anchor="middle" font-family="${SERIF}" font-size="${symbolSize}" letter-spacing="1" fill="${CARD_PAPER.paper}">${escapeXml(a.symbol)}</text>
  <text x="${cx}" y="283" text-anchor="middle" font-family="${SERIF}" font-size="17" font-style="italic" fill="${CARD_PAPER.ink}">${escapeXml(a.name)}</text>
  <line x1="34" y1="297" x2="266" y2="297" stroke="${CARD_PAPER.muted}" stroke-width="0.5"/>
  <text x="36" y="320" font-family="${SANS}" font-size="8" font-weight="600" letter-spacing="1.4" fill="${CARD_PAPER.muted}">LEVERAGE</text>
  <line x1="92" y1="317" x2="226" y2="317" stroke="${CARD_PAPER.muted}" stroke-width="0.8" stroke-dasharray="0.8 2.6"/>
  <text x="264" y="321" text-anchor="end" font-family="${SERIF}" font-size="17" fill="${CARD_PAPER.ink}">${r.leverage}×</text>
  <text x="36" y="343" font-family="${SANS}" font-size="8" font-weight="600" letter-spacing="1.4" fill="${CARD_PAPER.muted}">STOP-LOSS</text>
  <line x1="94" y1="340" x2="218" y2="340" stroke="${CARD_PAPER.muted}" stroke-width="0.8" stroke-dasharray="0.8 2.6"/>
  <text x="264" y="344" text-anchor="end" font-family="${SERIF}" font-size="17" fill="${CARD_PAPER.ink}">${stop}</text>
  <line x1="34" y1="356" x2="266" y2="356" stroke="${CARD_PAPER.muted}" stroke-width="0.5"/>
  ${pips(r.index, cx, 372, mark)}
  <text x="${cx}" y="391" text-anchor="middle" font-family="${SANS}" font-size="8.5" font-weight="600" letter-spacing="2.6" fill="${mark}">${r.name.toUpperCase()}</text>
  <text x="${cx}" y="401" text-anchor="middle" font-family="${SANS}" font-size="4.6" letter-spacing="0.6" fill="${CARD_PAPER.muted}">${escapeXml(bearer)}</text>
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
    description: `A Market Clash card: trade ${a.name} (${a.symbol}) at ${r.leverage}× leverage with a $${(r.stopLossCents / 100).toLocaleString("en-US")} stop-loss in 1v1 price battles on Solana.`,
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
