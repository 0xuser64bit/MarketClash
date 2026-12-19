/** Display helpers shared by the UI and the house bot's logs. */

const LAMPORTS_PER_SOL = 1_000_000_000;

/** A stake for display: "Free" for zero, otherwise SOL with up to three decimals. */
export function formatSol(lamports: bigint): string {
  if (lamports === 0n) return "Free";
  const sol = Number(lamports) / LAMPORTS_PER_SOL;
  return `${sol.toLocaleString("en-US", { maximumFractionDigits: 3 })} SOL`;
}
