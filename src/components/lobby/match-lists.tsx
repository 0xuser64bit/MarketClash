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
import { CardPicker } from "@/components/cards/card-picker";
import {
  requireSigner,
  useOpenMatches,
  usePlayerMatches,
  useProgram,
  useSigner,
} from "@/components/hooks/use-chain";
import { usePoll } from "@/components/hooks/use-poll";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { SigningNote } from "@/components/ui/signing-note";
import { shortKey } from "@/components/wallet/wallet-button";
import { formatSol } from "@/lib/format";
import { RULES, asset, rarity } from "@/lib/rules";
import { ErrorText, Panel } from "./panel";

export function OpenMatches({ cards }: { cards: readonly OwnedCard[] }) {
  const { publicKey } = useWallet();
  const open = useOpenMatches();
  const [joining, setJoining] = useState<MatchView | null>(null);
  const visible = (open.data ?? []).filter((m) => canJoin(m, publicKey));

  return (
    <Panel title="Open matches">
      {open.loading && <p className="text-sm text-foreground/60">Loading…</p>}
      {!open.loading && visible.length === 0 && (
        <p className="text-sm text-foreground/60">
          No open matches right now. Create one, or play the house bot.
        </p>
      )}
      <ul className="flex flex-col gap-2">
        {visible.map((m) => (
          <li
            key={m.address.toBase58()}
            className="flex items-center justify-between gap-3 rounded-xl border border-white/10 px-3 py-2"
          >
            <div className="min-w-0">
              <p className="text-sm font-medium">
                {formatSol(m.stakeLamports)} · {m.windowSecs}s window
                {!m.invited.equals(PublicKey.default) && (
                  <span className="ml-2 text-xs text-violet-300">
                    Invited you
                  </span>
                )}
              </p>
              <p className="truncate text-xs text-foreground/55">
                by{" "}
                <span className="font-mono">
                  {shortKey(m.creator.toBase58())}
                </span>{" "}
                ·{" "}
                {m.loadouts[0]
                  ?.map(
                    (c) =>
                      `${asset(c.asset).symbol} ${rarity(c.rarity).leverage}x`,
                  )
                  .join(", ")}
              </p>
            </div>
            <Button variant="secondary" onClick={() => setJoining(m)}>
              Join
            </Button>
          </li>
        ))}
      </ul>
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
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  };

  return (
    <Modal labelledBy="join-title" onClose={onClose} dismissible={!busy}>
      <div>
        <h2 id="join-title" className="text-lg font-semibold">
          Join match · {formatSol(match.stakeLamports)} · {match.windowSecs}s
          window
        </h2>
        <p className="mt-1 text-sm text-foreground/60">
          Your opponent plays{" "}
          {match.loadouts[0]
            ?.map((c) => `${asset(c.asset).symbol} ${rarity(c.rarity).name}`)
            .join(", ")}
          .
        </p>
        <div className="mt-4">
          <CardPicker
            cards={cards}
            selected={selected}
            onChange={setSelected}
          />
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Button
            onClick={() => void join()}
            disabled={busy || loadout.length !== RULES.loadoutSize}
          >
            {busy ? "Waiting for wallet…" : "Join and start"}
          </Button>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
        </div>
        {signer && (
          <div className="mt-3">
            <SigningNote
              payer={shortKey(signer.publicKey.toBase58())}
              effect={`Joins${match.stakeLamports > 0n ? `, escrows ${formatSol(match.stakeLamports)}` : ""} and delegates the match to a MagicBlock Ephemeral Rollup in one transaction.`}
            />
          </div>
        )}
        <ErrorText error={error} />
      </div>
    </Modal>
  );
}

const STATUS_LABEL: Record<string, string> = {
  open: "Waiting",
  ready: "Starting",
  awaitingSeed: "Starting",
  active: "Live",
  finished: "Finished",
  voided: "Voided",
};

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

  const rows = useMemo(() => {
    const byKey = new Map<string, { view: MatchView; live: boolean }>();
    for (const m of onChain.data ?? [])
      byKey.set(m.address.toBase58(), { view: m, live: false });
    for (const { view, location } of localMatches.data ?? []) {
      const mine = publicKey && view.players.some((p) => p.equals(publicKey));
      if (mine || location === "delegated")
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
      {rows.length === 0 && (
        <p className="text-sm text-foreground/60">No matches yet.</p>
      )}
      <ul className="flex flex-col gap-2">
        {rows.map(({ view: m, live }) => {
          const key = m.address.toBase58();
          const settledLabel = m.settled ? "Settled" : STATUS_LABEL[m.status];
          return (
            <li
              key={key}
              className="flex items-center justify-between gap-3 rounded-xl border border-white/10 px-3 py-2"
            >
              <div className="min-w-0">
                <p className="text-sm font-medium">
                  <span
                    className={live ? "text-emerald-300" : "text-foreground/70"}
                  >
                    {live ? "Live on ER" : settledLabel}
                  </span>
                  {" · "}
                  {formatSol(m.stakeLamports)}
                </p>
                <p className="truncate font-mono text-xs text-foreground/50">
                  {shortKey(key)}
                </p>
              </div>
              <div className="flex gap-2">
                {m.status === "open" &&
                  publicKey &&
                  m.creator.equals(publicKey) && (
                    <Button
                      variant="danger"
                      onClick={() => void cancel(m)}
                      disabled={busy === key}
                    >
                      {busy === key ? "Cancelling…" : "Cancel"}
                    </Button>
                  )}
                <Link
                  href={`/match/${key}`}
                  className="rounded-lg border border-white/15 px-3 py-2 text-sm font-semibold hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-violet-400"
                >
                  Open
                </Link>
              </div>
            </li>
          );
        })}
      </ul>
      <ErrorText error={error} />
    </Panel>
  );
}
