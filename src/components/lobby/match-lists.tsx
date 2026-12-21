"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import { PublicKey } from "@solana/web3.js";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  type MatchView,
  type OwnedCard,
  fetchMatchesByAddress,
} from "@/chain/client";
import { baseConnection } from "@/chain/connections";
import { canJoin, cancelMatch, joinMatch } from "@/chain/lobby";
import { sessionMatchKeys } from "@/chain/session";
import { CardImage } from "@/components/cards/card-image";
import { TiltCard } from "@/components/cards/tilt-card";
import { CardPicker } from "@/components/cards/card-picker";
import {
  requireSigner,
  useOpenMatches,
  usePlayerMatches,
  useProgram,
  useSigner,
} from "@/components/hooks/use-chain";
import { usePoll } from "@/components/hooks/use-poll";
import { Reading } from "@/components/site/loader";
import { Button, buttonClass } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { SigningNote } from "@/components/ui/signing-note";
import { shortKey } from "@/components/wallet/wallet-button";
import { formatSol } from "@/lib/format";
import { HOUSE_BOT_KEYS } from "@/lib/house-bots";
import { RULES, asset, formatPnl, rarity } from "@/lib/rules";
import { type SummaryTone, matchSummary } from "./match-summary";
import { ErrorText, Panel } from "./panel";

export function OpenMatches({ cards }: { cards: readonly OwnedCard[] }) {
  const { publicKey } = useWallet();
  const open = useOpenMatches();
  const [joining, setJoining] = useState<MatchView | null>(null);
  const visible = (open.data ?? []).filter((m) => canJoin(m, publicKey));

  return (
    <Panel
      title="Open seats"
      actions={
        visible.length > 0 && (
          <span className="figure text-xs text-ink-3">{visible.length}</span>
        )
      }
    >
      {open.loading && <Reading label="Reading open seats…" />}
      {!open.loading && visible.length === 0 && (
        <p className="text-sm leading-relaxed text-ink-3">
          No open seats. Start a match and it lists here.
        </p>
      )}
      {visible.length > 0 && (
        <ul className="flex flex-col">
          {visible.map((m) => (
            <li
              key={m.address.toBase58()}
              className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-line py-4 first:pt-0 last:border-b-0 last:pb-0"
            >
              <div className="flex min-w-0 flex-wrap items-center gap-x-5 gap-y-2">
                <ul aria-hidden className="flex items-center gap-1.5">
                  {(m.loadouts[0] ?? []).map((c, i) => (
                    <li key={i} className="w-8">
                      <CardImage
                        assetIndex={c.asset}
                        rarityIndex={c.rarity}
                        width={44}
                        decorative
                        className="w-full rounded-[4px] shadow-card"
                      />
                    </li>
                  ))}
                </ul>
                <div className="flex min-w-0 flex-col gap-0.5">
                  <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
                    <span className="figure text-ink">
                      {formatSol(m.stakeLamports)}
                    </span>
                    <span className="figure text-ink-2">{m.windowSecs} s</span>
                    <span className="text-ink-3">
                      by{" "}
                      <span className="figure">
                        {shortKey(m.creator.toBase58())}
                      </span>
                    </span>
                    {!m.invited.equals(PublicKey.default) && (
                      <span className="caps text-gold">Invited you</span>
                    )}
                  </p>
                  <p className="truncate text-xs text-ink-3">
                    {loadoutLine(m.loadouts[0])}
                  </p>
                </div>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setJoining(m)}
                aria-label={`Join ${shortKey(m.creator.toBase58())}’s match`}
              >
                Join
              </Button>
            </li>
          ))}
        </ul>
      )}
      {joining && (
        <JoinDialog
          match={joining}
          cards={cards}
          onClose={() => setJoining(null)}
        />
      )}
    </Panel>
  );
}

function loadoutLine(
  loadout: MatchView["loadouts"][number] | undefined,
): string {
  return (loadout ?? [])
    .map((c) => `${asset(c.asset).symbol} ${rarity(c.rarity).leverage}×`)
    .join(" · ");
}

export function JoinDialog({
  match,
  cards,
  onClose,
}: {
  match: MatchView;
  cards: readonly OwnedCard[];
  onClose: () => void;
}) {
  const program = useProgram();
  const signer = useSigner();
  const router = useRouter();
  const [selected, setSelected] = useState<string[]>(() =>
    cards.slice(0, 3).map((c) => c.mint.toBase58()),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const loadout = selected
    .map((m) => cards.find((c) => c.mint.toBase58() === m))
    .filter((c): c is OwnedCard => !!c);

  const join = async () => {
    setBusy(true);
    setError(null);
    try {
      await joinMatch(
        program,
        baseConnection(),
        requireSigner(signer),
        window.localStorage,
        match,
        loadout,
      );
      router.push(`/match/${match.address.toBase58()}`);
      // As in CreateMatch: a cached page can survive the push, so busy must not.
      setBusy(false);
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  };

  const theirs = match.loadouts[0] ?? [];
  return (
    <Modal labelledBy="join-title" onClose={onClose} dismissible={!busy}>
      <div className="flex flex-col gap-7">
        <header className="flex flex-col gap-2">
          <p className="caps">Join match</p>
          <h2 id="join-title" className="font-serif text-3xl leading-tight">
            Take the seat
          </h2>
          <p className="text-sm leading-relaxed text-ink-2">
            Best of {RULES.rounds} ·{" "}
            <span className="figure text-ink">{match.windowSecs} s</span>{" "}
            windows ·{" "}
            <span className="text-ink">
              {match.stakeLamports > 0n
                ? `${formatSol(match.stakeLamports)} each`
                : "free"}
            </span>
          </p>
        </header>
        <section aria-labelledby="their-hand" className="flex flex-col gap-3">
          <h3 id="their-hand" className="caps">
            Their loadout
          </h3>
          <ul className="flex gap-3">
            {theirs.map((c, i) => (
              <li key={i} className="w-20">
                <TiltCard>
                  <CardImage
                    assetIndex={c.asset}
                    rarityIndex={c.rarity}
                    width={80}
                    className="w-full rounded-[6px] shadow-card"
                  />
                </TiltCard>
              </li>
            ))}
          </ul>
        </section>
        <CardPicker
          cards={cards}
          selected={selected}
          onChange={setSelected}
          legend="Your loadout"
        />
        <div className="flex flex-col gap-3 border-t border-line pt-6">
          <div className="flex flex-wrap items-center gap-3">
            <Button
              size="lg"
              onClick={() => void join()}
              disabled={busy || loadout.length !== RULES.loadoutSize}
            >
              {busy ? "Waiting for wallet…" : "Join and start"}
            </Button>
            <Button variant="quiet" size="lg" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
          </div>
          {signer && (
            <SigningNote
              payer={shortKey(signer.publicKey.toBase58())}
              effect={`Joins${match.stakeLamports > 0n ? `, escrows ${formatSol(match.stakeLamports)}` : ""} and delegates the match to its rollup in one transaction.`}
            />
          )}
          <ErrorText error={error} />
        </div>
      </div>
    </Modal>
  );
}

export function MyMatches() {
  const { publicKey } = useWallet();
  const program = useProgram();
  const signer = useSigner();
  const onChain = usePlayerMatches(publicKey);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);

  // Matches this browser holds session keys for: live ones are delegated, so the
  // program-account query above cannot see them.
  const localMatches = usePoll(
    publicKey ? `local:${publicKey.toBase58()}` : null,
    () =>
      fetchMatchesByAddress(
        program,
        baseConnection(),
        sessionMatchKeys(window.localStorage),
      ),
    10_000,
  );
  const reading = onChain.loading && localMatches.loading;

  const rows = useMemo(() => {
    const byKey = new Map<string, { view: MatchView; live: boolean }>();
    for (const m of onChain.data ?? [])
      byKey.set(m.address.toBase58(), { view: m, live: false });
    for (const { view, location } of localMatches.data ?? []) {
      const mine = publicKey && view.players.some((p) => p.equals(publicKey));
      if (mine)
        byKey.set(view.address.toBase58(), {
          view,
          live: location === "delegated",
        });
    }
    return [...byKey.values()]
      .sort((a, b) => b.view.createdAt - a.view.createdAt)
      .slice(0, 12);
  }, [onChain.data, localMatches.data, publicKey]);

  const cancel = async (m: MatchView) => {
    setBusy(m.address.toBase58());
    setError(null);
    try {
      await cancelMatch(program, baseConnection(), requireSigner(signer), m);
      await onChain.refresh();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(null);
    }
  };

  return (
    <Panel title="Your matches">
      {reading && rows.length === 0 && <Reading label="Reading matches…" />}
      {!reading && rows.length === 0 && (
        <p className="text-sm text-ink-3">No matches yet.</p>
      )}
      {rows.length > 0 && (
        <ul className="flex flex-col">
          {rows.map(({ view: m, live }) => {
            const key = m.address.toBase58();
            const summary = matchSummary(m, publicKey, live, HOUSE_BOT_KEYS);
            const mine =
              m.status === "open" && publicKey && m.creator.equals(publicKey);
            return (
              <li
                key={key}
                className="flex flex-col gap-2 border-b border-line py-3.5 first:pt-0 last:border-b-0 last:pb-0"
              >
                <div className="flex items-baseline justify-between gap-3">
                  <span
                    className={`flex items-center gap-2 text-sm ${TONE[summary.tone]}`}
                  >
                    {summary.tone === "live" && (
                      <span
                        aria-hidden
                        className="size-1.5 rounded-full bg-gain"
                      />
                    )}
                    {summary.status}
                  </span>
                  {summary.totalCents !== null && (
                    <span
                      className={`figure text-sm ${summary.totalCents > 0 ? "text-gain" : summary.totalCents < 0 ? "text-loss" : "text-ink-2"}`}
                    >
                      {formatPnl(summary.totalCents)}
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="truncate text-sm text-ink">
                      vs {summary.opponent}
                    </span>
                    <span className="figure truncate text-xs text-ink-3">
                      {formatSol(m.stakeLamports)} · {m.windowSecs} s
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    {mine && (
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => void cancel(m)}
                        disabled={busy === key}
                        aria-label={`Cancel match ${shortKey(key)}`}
                      >
                        {busy === key ? "Cancelling…" : "Cancel"}
                      </Button>
                    )}
                    <Link
                      href={`/match/${key}`}
                      className={buttonClass("quiet", "", "sm")}
                      aria-label={`Open match ${shortKey(key)}`}
                    >
                      Open →
                    </Link>
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <ErrorText error={error} />
    </Panel>
  );
}

const TONE: Record<SummaryTone, string> = {
  live: "text-ink",
  gain: "text-gain",
  loss: "text-loss",
  attention: "text-gold",
  muted: "text-ink-3",
};
