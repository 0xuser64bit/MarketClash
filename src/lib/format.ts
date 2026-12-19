/** Display helpers shared by the UI and the house bot's logs. */

const LAMPORTS_PER_SOL = 1_000_000_000;

/** A stake for display: "Free" for zero, otherwise SOL with up to three decimals. */
/** A base58 key as its first and last four characters, e.g. "F5v1…7fNU". */
export function shortKey(key: string): string {
  return `${key.slice(0, 4)}…${key.slice(-4)}`;
}

export function formatSol(lamports: bigint): string {
  if (lamports === 0n) return "Free";
  const sol = Number(lamports) / LAMPORTS_PER_SOL;
  return `${sol.toLocaleString("en-US", { maximumFractionDigits: 3 })} SOL`;
}

/** Change over the series in basis points, or null until there are two points. */
export function seriesChangeBp(series: readonly bigint[]): number | null {
  const first = series[0];
  const last = series[series.length - 1];
  if (series.length < 2 || !first || !last || first <= 0n) return null;
  return Number(((last - first) * 1_000_000n) / first) / 100;
}
