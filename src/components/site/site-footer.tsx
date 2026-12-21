import Link from "next/link";
import { addressUrl } from "@/chain/explorer";
import { PROGRAM_ID } from "@/chain/program";
import { REPO_URL } from "@/lib/site";
import { NAV } from "./nav";
import { Mark } from "./wordmark";

const PROGRAM = PROGRAM_ID.toBase58();

export function SiteFooter() {
  return (
    <footer className="mt-20 border-t border-line">
      <div className="shell grid gap-10 py-10 text-sm sm:grid-cols-[1.4fr_1fr_1.4fr]">
        <div className="flex flex-col gap-3">
          <p className="flex items-center gap-2 text-ink">
            <Mark className="size-[1.125rem]" />
            <span className="font-serif text-base">Market Clash</span>
          </p>
          <p className="max-w-xs leading-relaxed text-ink-3">
            A duel on live prices. Solana devnet: test SOL, and demo cards with
            no monetary value.
          </p>
        </div>
        <nav aria-label="Footer" className="flex flex-col gap-2">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="w-fit text-ink-2 hover:text-ink"
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
          <dt className="text-ink-3">Program</dt>
          <dd>
            <a
              className="figure text-ink-2 hover:text-ink"
              href={addressUrl(PROGRAM)}
              target="_blank"
              rel="noreferrer"
              title={PROGRAM}
            >
              {PROGRAM.slice(0, 4)}…{PROGRAM.slice(-4)} ↗
            </a>
          </dd>
          <dt className="text-ink-3">Runs on</dt>
          <dd className="text-ink-2">
            MagicBlock Ephemeral Rollups, VRF and price oracle
          </dd>
          <dt className="text-ink-3">Source</dt>
          <dd>
            <a
              className="text-ink-2 hover:text-ink"
              href={REPO_URL}
              target="_blank"
              rel="noreferrer"
            >
              GitHub ↗
            </a>
          </dd>
        </dl>
      </div>
    </footer>
  );
}
