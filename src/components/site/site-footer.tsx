import { addressUrl } from "@/chain/explorer";
import { PROGRAM_ID } from "@/chain/program";

const PROGRAM = PROGRAM_ID.toBase58();

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-white/10">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-2 px-4 py-6 text-sm text-foreground/50 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p>
          Market Clash · built on Solana with MagicBlock Ephemeral Rollups, VRF
          and price oracles.
        </p>
        <a
          className="font-mono text-xs underline hover:text-foreground"
          href={addressUrl(PROGRAM)}
          target="_blank"
          rel="noreferrer"
        >
          Program {PROGRAM.slice(0, 4)}…{PROGRAM.slice(-4)}
        </a>
      </div>
    </footer>
  );
}
