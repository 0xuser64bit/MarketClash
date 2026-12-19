"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import {
  Keypair,
  PublicKey,
  type TransactionInstruction,
} from "@solana/web3.js";
import Link from "next/link";
import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import {
  type MatchView,
  claimRewardIx,
  commitMoveIx,
  fetchProfile,
  rotateSessionKeyIx,
  settleMatchIx,
} from "@/chain/client";
import { commitmentHash, randomSalt } from "@/chain/commitment";
import {
  BlockhashCache,
  baseConnection,
  erConnection,
} from "@/chain/connections";
import { addressUrl, txUrl } from "@/chain/explorer";
import { canJoin } from "@/chain/lobby";
import { PROGRAM_ID } from "@/chain/program";
import {
  loadMove,
  loadSession,
  saveMove,
  sessionRecord,
  setSessionKey,
} from "@/chain/session";
import { keypairSigner, sendInstructions } from "@/chain/tx";
import { DEFAULT_VALIDATOR, validatorByIdentity } from "@/chain/validators";
import { GameHost } from "@/components/game/game-host";
import {
  type ActivityEntry,
  useActivity,
} from "@/components/hooks/use-activity";
import {
  requireSigner,
  useOwnedCards,
  useProgram,
  useSigner,
  userMessage,
} from "@/components/hooks/use-chain";
import {
  useChainClock,
  useMatch,
  usePrices,
} from "@/components/hooks/use-match";
import { useAutopilot } from "@/components/hooks/use-autopilot";
import { usePoll } from "@/components/hooks/use-poll";
import { JoinDialog } from "@/components/lobby/match-lists";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { SigningNote } from "@/components/ui/signing-note";
import { shortKey, WalletButton } from "@/components/wallet/wallet-button";
import { env } from "@/env";
import type { ArenaIntent } from "@/game/arena-state";
import { formatSol } from "@/lib/format";
import {
  DIRECTION_LONG,
  DIRECTION_SHORT,
  type Direction,
  RULES,
  asset,
  formatPnl,
  rarity,
} from "@/lib/rules";
import { defaultLabels, playedMask, toArenaState } from "./arena-model";

function subscribeStorage(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

function parseKey(value: string): PublicKey | null {
  try {
    return new PublicKey(value);
  } catch {
    return null;
  }
}

/** The live match: arena, move controls, automatic reveals and cranks, settlement and proof. */
export function MatchRoom({ address }: { address: string }) {
  const matchKey = useMemo(() => parseKey(address), [address]);
  const program = useProgram();
  const { publicKey } = useWallet();
  const signer = useSigner();
  const live = useMatch(matchKey);
  const match = live.match;
  const validator =
    live.validator ??
    (match ? validatorByIdentity(match.validator) : undefined) ??
    DEFAULT_VALIDATOR;
  const er = useMemo(() => erConnection(validator), [validator]);
  const onEr = live.location === "delegated";
  // Act only on live state, never on the Solana copy taken at delegation.
  const actionable = live.live;
  const clock = useChainClock(onEr ? er : null);
  const prices = usePrices(validator);
  const { entries, track } = useActivity();
  const blockhashes = useMemo(() => new BlockhashCache(er), [er]);

  // The session key lives in localStorage; read it as an external store so a reload,
  // another tab or "restore controls" all show up without effects.
  const storedSession = useSyncExternalStore(
    subscribeStorage,
    () => (matchKey ? sessionRecord(window.localStorage, matchKey) : null),
    () => null,
  );
  const session = useMemo(
    () =>
      storedSession && matchKey
        ? loadSession(window.localStorage, matchKey)
        : null,
    [storedSession, matchKey],
  );
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [joining, setJoining] = useState(false);

  const seat = useMemo<0 | 1 | null>(() => {
    if (!match) return null;
    for (const s of [0, 1] as const) {
      if (publicKey && match.players[s].equals(publicKey)) return s;
    }
    for (const s of [0, 1] as const) {
      if (session && match.sessionKeys[s].equals(session.publicKey)) return s;
    }
    return null;
  }, [match, publicKey, session]);
  const sessionValid =
    seat !== null &&
    session !== null &&
    match?.sessionKeys[seat].equals(session.publicKey) === true;

  // A pick belongs to one round: a new round (or status) starts with nothing selected.
  const roundKey = match ? `${match.status}:${match.round}` : "";
  const [pick, setPick] = useState<{
    key: string;
    card: number | null;
    direction: Direction | null;
  }>({ key: "", card: null, direction: null });
  const selectedCard = pick.key === roundKey ? pick.card : null;
  const direction = pick.key === roundKey ? pick.direction : null;
  const setSelectedCard = useCallback(
    (card: number | null) =>
      setPick((p) => ({
        key: roundKey,
        card,
        direction: p.key === roundKey ? p.direction : null,
      })),
    [roundKey],
  );
  const setDirection = (value: Direction) =>
    setPick((p) => ({
      key: roundKey,
      card: p.key === roundKey ? p.card : null,
      direction: value,
    }));

  const players = usePoll(
    match
      ? `players:${match.players[0].toBase58()}:${match.players[1].toBase58()}`
      : null,
    () =>
      Promise.all(
        (match as MatchView).players.map((p) =>
          p.equals(PublicKey.default)
            ? Promise.resolve(null)
            : fetchProfile(program, baseConnection(), p),
        ),
      ),
    20_000,
  );

  // ---- Automatic actions: reveal at the window close, crank deadlines, return to Solana.
  const sendEr = useCallback(
    async (
      label: string,
      kp: Keypair,
      ix: TransactionInstruction,
      automatic = false,
    ) =>
      track(
        label,
        validator,
        () =>
          sendInstructions(er, keypairSigner(kp), [ix], {
            executedOnSend: true,
            getBlockhash: () => blockhashes.get(),
          }),
        // Both clients race to crank; a lost race is expected and stays out of the log.
        { listFailure: !automatic },
      ),
    [track, validator, er, blockhashes],
  );
  const sendAutomatic = useCallback(
    (label: string, kp: Keypair, ix: TransactionInstruction) =>
      sendEr(label, kp, ix, true),
    [sendEr],
  );
  useAutopilot(
    {
      match,
      seat,
      session: sessionValid ? session : null,
      now: clock.now,
      onEr: onEr && actionable,
    },
    program,
    sendAutomatic,
  );

  // ---- Player actions.
  const run = async (label: string, action: () => Promise<unknown>) => {
    setBusy(label);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(null);
    }
  };

  const lockIn = () =>
    run("commit", async () => {
      if (
        !match ||
        seat === null ||
        !session ||
        selectedCard === null ||
        direction === null ||
        match.committed[seat]
      )
        return;
      // Earlier attempts this round stay stored: if one landed after all, the reveal
      // uses it (the program refuses a second commit).
      const salt = randomSalt();
      saveMove(window.localStorage, match.address, match.round, {
        card: selectedCard,
        direction,
        salt,
      });
      const hash = await commitmentHash(
        match.address,
        match.round,
        seat,
        selectedCard,
        direction,
        salt,
      );
      await sendEr(
        `Commit round ${match.round + 1}`,
        session,
        await commitMoveIx(
          program,
          session.publicKey,
          match.address,
          match.round,
          hash,
        ),
      );
    });

  const restoreControls = () =>
    run("restore", async () => {
      if (!match) return;
      const wallet = requireSigner(signer);
      // The new key is stored only once the rotation succeeded, and stored moves are
      // kept, so a failed or repeated restore never loses a salt.
      const fresh = Keypair.generate();
      await track("Rotate session key", validator, async () =>
        sendInstructions(
          er,
          wallet,
          [
            await rotateSessionKeyIx(
              program,
              wallet.publicKey,
              match.address,
              fresh.publicKey,
            ),
          ],
          {
            executedOnSend: true,
          },
        ),
      );
      setSessionKey(window.localStorage, match.address, fresh);
    });

  const settle = () =>
    run("settle", async () => {
      if (!match) return;
      const wallet = requireSigner(signer);
      await track("Settle on Solana", null, async () =>
        sendInstructions(baseConnection(), wallet, [
          await settleMatchIx(
            program,
            wallet.publicKey,
            match.address,
            match.players,
          ),
        ]),
      );
      await players.refresh();
    });

  const claim = () =>
    run("claim", async () => {
      if (!match) return;
      const wallet = requireSigner(signer);
      const mint = Keypair.generate();
      await track("Claim reward card", null, async () =>
        sendInstructions(
          baseConnection(),
          wallet,
          [
            await claimRewardIx(
              program,
              wallet.publicKey,
              match.address,
              mint.publicKey,
            ),
          ],
          {
            signers: [mint],
          },
        ),
      );
    });

  const onIntent = useCallback(
    (intent: ArenaIntent) => {
      if (intent.type !== "select-card" || !match || seat === null) return;
      if (playedMask(match, seat).has(intent.index)) return;
      setSelectedCard(intent.index);
    },
    [match, seat, setSelectedCard],
  );

  // The move this browser committed for the current round (re-read when the stored
  // record changes, e.g. right after a commit).
  const localMove = useMemo(
    () =>
      storedSession && match
        ? loadMove(window.localStorage, match.address, match.round)
        : null,
    [storedSession, match],
  );

  const houseBot = env.NEXT_PUBLIC_HOUSE_BOT;
  const arena = useMemo(() => {
    if (!match) return undefined;
    const labels = defaultLabels(match, houseBot);
    const profiles = players.data;
    return toArenaState({
      match,
      seat,
      clockOffset: clock.offset,
      selectedCard,
      localMove,
      history: {
        prices: prices.history.map((series) => series.map((p) => p.price)),
      },
      labels: {
        names: labels.names,
        details: [0, 1].map((s) => {
          const p = profiles?.[s];
          return p
            ? `Rating ${p.rating} · ${p.wins}W ${p.losses}L`
            : labels.details[s];
        }) as [string, string],
      },
    });
  }, [
    match,
    seat,
    clock.offset,
    selectedCard,
    localMove,
    prices.history,
    players.data,
    houseBot,
  ]);

  if (!matchKey) {
    return <p role="alert">That is not a valid match address.</p>;
  }
  if (live.location === "loading") {
    return (
      <p aria-live="polite" className="text-foreground/60">
        Finding the match on Solana…
      </p>
    );
  }
  if (!match) {
    return (
      <div className="flex flex-col gap-3">
        <p role="alert">
          This match does not exist (it may have been cancelled).
        </p>
        <Link href="/play" className="text-violet-300 underline">
          Back to the lobby
        </Link>
      </div>
    );
  }

  const now = clock.now ?? 0;
  const canCommit =
    actionable &&
    seat !== null &&
    match.status === "active" &&
    match.phase === "commit" &&
    !match.committed[seat];
  const played = seat === null ? new Set<number>() : playedMask(match, seat);
  const timeLeft =
    match.status === "active"
      ? Math.max(
          0,
          Math.ceil(
            (match.phase === "window" ? match.windowEnd : match.phaseDeadline) -
              now,
          ),
        )
      : null;
  const backOnSolana = live.location === "base";
  const isWinner = seat !== null && match.winner === seat;
  const walletIsPlayer =
    seat !== null &&
    publicKey !== null &&
    match.players[seat].equals(publicKey);

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      {/* The arena is 4:3; cap its width so it fits the viewport height. */}
      <div className="mx-auto w-full max-w-[calc((100vh-130px)*4/3)] lg:sticky lg:top-4">
        <GameHost state={arena} onIntent={onIntent} label="Match arena" />
      </div>
      <div className="flex flex-col gap-4">
        {seat !== null &&
          actionable &&
          !sessionValid &&
          match.status !== "open" &&
          !backOnSolana && (
            <div className="rounded-xl border border-amber-300/30 bg-amber-300/10 p-4 text-sm">
              <p className="text-amber-100">
                This browser does not hold your session key for this match, so
                it cannot sign moves.
              </p>
              {walletIsPlayer ? (
                <div className="mt-3 flex flex-col gap-2">
                  <Button
                    onClick={() => void restoreControls()}
                    disabled={busy === "restore"}
                  >
                    {busy === "restore"
                      ? "Waiting for wallet…"
                      : "Restore controls here"}
                  </Button>
                  <SigningNote
                    payer={shortKey(publicKey.toBase58())}
                    effect="Replaces this seat's session key on the Ephemeral Rollup (no fee there)."
                  />
                </div>
              ) : (
                <div className="mt-3">
                  <WalletButton />
                </div>
              )}
            </div>
          )}

        {canCommit && sessionValid && (
          <section
            aria-label="Your move"
            className="rounded-2xl border border-white/10 bg-[#11151d] p-5"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg font-semibold">
                Round {match.round + 1}: pick a card and a side
              </h2>
              <p className="text-sm text-foreground/60">
                {timeLeft !== null && `${timeLeft}s left to commit`}
              </p>
            </div>
            <fieldset className="mt-4">
              <legend className="sr-only">Card</legend>
              <div className="flex flex-wrap gap-2">
                {match.loadouts[seat]?.map((card, i) => {
                  const used = played.has(i);
                  const a = asset(card.asset);
                  const r = rarity(card.rarity);
                  return (
                    <label
                      key={i}
                      className={`cursor-pointer rounded-lg border px-3 py-2 text-sm has-[:checked]:border-violet-400 has-[:checked]:bg-violet-500/20 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-violet-400 ${used ? "cursor-not-allowed border-white/5 opacity-40" : "border-white/15"}`}
                    >
                      <input
                        type="radio"
                        name="card"
                        className="sr-only"
                        disabled={used}
                        checked={selectedCard === i}
                        onChange={() => setSelectedCard(i)}
                      />
                      <span
                        className="font-semibold"
                        style={{ color: a.color }}
                      >
                        {a.symbol}
                      </span>{" "}
                      {r.name} · {r.leverage}x{used && " · played"}
                    </label>
                  );
                })}
              </div>
            </fieldset>
            <div className="mt-4 flex flex-wrap gap-3">
              <Button
                variant="long"
                aria-pressed={direction === DIRECTION_LONG}
                className={
                  direction === DIRECTION_LONG
                    ? "ring-2 ring-white"
                    : "opacity-80"
                }
                onClick={() => setDirection(DIRECTION_LONG)}
              >
                ▲ Long
              </Button>
              <Button
                variant="short"
                aria-pressed={direction === DIRECTION_SHORT}
                className={
                  direction === DIRECTION_SHORT
                    ? "ring-2 ring-white"
                    : "opacity-80"
                }
                onClick={() => setDirection(DIRECTION_SHORT)}
              >
                ▼ Short
              </Button>
              <Button
                onClick={() => void lockIn()}
                disabled={
                  selectedCard === null ||
                  direction === null ||
                  busy === "commit"
                }
              >
                {busy === "commit" ? "Locking…" : "Lock in move"}
              </Button>
            </div>
            <p className="mt-3 text-xs text-foreground/55">
              Your move is hidden by a hash commitment until the price window
              closes, then revealed automatically. Signed by this match&apos;s
              session key on the Ephemeral Rollup: no wallet pop-up, no fee.
            </p>
          </section>
        )}

        {match.status === "open" && (
          <section
            aria-label="Waiting"
            className="rounded-2xl border border-white/10 bg-[#11151d] p-5 text-sm"
          >
            <p>
              Waiting for an opponent · {formatSol(match.stakeLamports)} ·{" "}
              {match.windowSecs}s window
              {!match.invited.equals(PublicKey.default) &&
                ` · invite-only (${houseBot && match.invited.toBase58() === houseBot ? "house bot" : shortKey(match.invited.toBase58())})`}
            </p>
            {houseBot && match.invited.toBase58() === houseBot && (
              <p className="mt-2 text-foreground/60">
                The house bot usually joins within a few seconds.
              </p>
            )}
            {canJoin(match, publicKey) && (
              <div className="mt-3">
                <Button onClick={() => setJoining(true)}>
                  Join this match
                </Button>
              </div>
            )}
            {!publicKey && (
              <div className="mt-3">
                <WalletButton />
              </div>
            )}
          </section>
        )}

        {backOnSolana &&
          (match.status === "finished" || match.status === "voided") && (
            <section
              aria-label="Settlement"
              className="rounded-2xl border border-white/10 bg-[#11151d] p-5"
            >
              <h2 className="text-lg font-semibold">
                {match.status === "voided"
                  ? "Match voided"
                  : match.winner === 2
                    ? "Draw"
                    : seat === null
                      ? `Seat ${match.winner + 1} won`
                      : isWinner
                        ? "You won"
                        : "You lost"}
                {match.status === "finished" && (
                  <span className="ml-2 text-base font-normal text-foreground/60">
                    {formatPnl(match.totals[0])} vs {formatPnl(match.totals[1])}
                  </span>
                )}
              </h2>
              {!match.settled ? (
                <div className="mt-3 flex flex-col gap-2">
                  <p className="text-sm text-foreground/70">
                    The final state is back on Solana. Settlement pays out the
                    escrow and updates both ratings.
                  </p>
                  {walletIsPlayer ? (
                    <>
                      <div>
                        <Button
                          onClick={() => void settle()}
                          disabled={busy === "settle"}
                        >
                          {busy === "settle"
                            ? "Waiting for wallet…"
                            : "Settle match"}
                        </Button>
                      </div>
                      <SigningNote
                        payer={shortKey(publicKey.toBase58())}
                        effect={
                          match.stakeLamports > 0n
                            ? `Pays the ${formatSol(match.stakeLamports * 2n)} pot from the vault and records ratings.`
                            : "Records the result and both ratings."
                        }
                      />
                    </>
                  ) : (
                    <p className="text-sm text-foreground/60">
                      Either player can settle.
                    </p>
                  )}
                </div>
              ) : (
                <div className="mt-3 flex flex-col gap-2 text-sm">
                  <p className="text-foreground/70">Settled on Solana.</p>
                  {isWinner &&
                    walletIsPlayer &&
                    !match.rewardClaimed &&
                    match.status === "finished" && (
                      <>
                        <div>
                          <Button
                            onClick={() => void claim()}
                            disabled={busy === "claim"}
                          >
                            {busy === "claim"
                              ? "Waiting for wallet…"
                              : "Claim reward card"}
                          </Button>
                        </div>
                        <SigningNote
                          payer={shortKey(publicKey.toBase58())}
                          effect="Mints a new card. Its asset and rarity come from this match's VRF seed (50/30/15/5% Common to Legendary)."
                        />
                      </>
                    )}
                  {match.rewardClaimed && (
                    <p className="text-emerald-300">
                      {isWinner && walletIsPlayer
                        ? "Reward card claimed. See it in your collection."
                        : "The winner claimed their reward card."}
                    </p>
                  )}
                  <div className="flex gap-3">
                    <Link href="/play" className="text-violet-300 underline">
                      Play again
                    </Link>
                    <Link
                      href="/collection"
                      className="text-violet-300 underline"
                    >
                      Collection
                    </Link>
                  </div>
                </div>
              )}
            </section>
          )}

        {Boolean(error) && (
          <p role="alert" className="text-sm text-red-300">
            {userMessage(error)}
          </p>
        )}
        <ProofPanel
          match={match}
          onEr={onEr}
          validatorLabel={validator.label}
          validatorRpc={validator}
          entries={entries}
        />
      </div>
      {joining && (
        <JoinFromRoom match={match} onClose={() => setJoining(false)} />
      )}
    </div>
  );
}

function JoinFromRoom({
  match,
  onClose,
}: {
  match: MatchView;
  onClose: () => void;
}) {
  const { publicKey } = useWallet();
  const cards = useOwnedCards(publicKey);
  if (!cards.data) return null;
  if (cards.data.length < RULES.loadoutSize) {
    return (
      <Modal label="Join" onClose={onClose} className="max-w-md">
        <p>
          You need three cards to join. Claim your free starter deck in the
          lobby first.
        </p>
        <div className="mt-4 flex gap-3">
          <Link href="/play" className="text-violet-300 underline">
            Go to the lobby
          </Link>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        </div>
      </Modal>
    );
  }
  return <JoinDialog match={match} cards={cards.data} onClose={onClose} />;
}

function ProofPanel({
  match,
  onEr,
  validatorLabel,
  validatorRpc,
  entries,
}: {
  match: MatchView;
  onEr: boolean;
  validatorLabel: string;
  validatorRpc: Parameters<typeof addressUrl>[1];
  entries: readonly ActivityEntry[];
}) {
  const erTimes = entries.filter((e) => e.ok && e.validator).map((e) => e.ms);
  const median = erTimes.length
    ? [...erTimes].sort((a, b) => a - b)[Math.floor(erTimes.length / 2)]
    : null;
  return (
    <aside
      aria-label="Onchain proof"
      className="flex flex-col gap-4 rounded-2xl border border-white/10 bg-[#11151d] p-5 text-sm"
    >
      <div>
        <h2 className="text-base font-semibold">Onchain proof</h2>
        <p className="mt-1 text-foreground/60">
          {onEr
            ? `Live on the MagicBlock Ephemeral Rollup (${validatorLabel}).`
            : match.status === "open"
              ? "On Solana devnet, waiting for an opponent."
              : "On Solana devnet."}
        </p>
      </div>
      <ul className="flex flex-col gap-1.5">
        <li>
          <a
            className="text-violet-300 underline"
            href={addressUrl(match.address)}
            target="_blank"
            rel="noreferrer"
          >
            Match account on Solana
          </a>
        </li>
        {(onEr || match.delegatedAt > 0) && (
          <li>
            <a
              className="text-violet-300 underline"
              href={addressUrl(match.address, validatorRpc)}
              target="_blank"
              rel="noreferrer"
            >
              Live state on the Ephemeral Rollup
            </a>
          </li>
        )}
        <li>
          <a
            className="text-violet-300 underline"
            href={addressUrl(PROGRAM_ID)}
            target="_blank"
            rel="noreferrer"
          >
            market_clash program
          </a>
        </li>
      </ul>
      <dl className="grid grid-cols-2 gap-2">
        <div>
          <dt className="text-xs text-foreground/50">Stake</dt>
          <dd>{formatSol(match.stakeLamports)}</dd>
        </div>
        <div>
          <dt className="text-xs text-foreground/50">Window</dt>
          <dd>{match.windowSecs}s</dd>
        </div>
        <div>
          <dt className="text-xs text-foreground/50">Match #</dt>
          <dd>{match.matchId.toString()}</dd>
        </div>
        <div>
          <dt className="text-xs text-foreground/50">ER tx (median)</dt>
          <dd>{median === null ? "—" : `${median} ms`}</dd>
        </div>
      </dl>
      <div>
        <h3 className="text-xs font-semibold tracking-wide text-foreground/50 uppercase">
          This session&apos;s transactions
        </h3>
        {entries.length === 0 && (
          <p className="mt-1 text-foreground/50">None yet.</p>
        )}
        <ol className="mt-2 flex flex-col gap-1.5" aria-live="polite">
          {entries.map((e) => (
            <li key={e.id} className="flex items-center justify-between gap-2">
              <span className={e.ok ? "" : "text-red-300"}>
                {e.label}
                <span className="ml-1 text-xs text-foreground/45">
                  {e.validator ? "ER" : "Solana"} · {e.ms} ms
                </span>
              </span>
              {e.signature && (
                <a
                  className="shrink-0 text-xs text-violet-300 underline"
                  href={txUrl(e.signature, e.validator)}
                  target="_blank"
                  rel="noreferrer"
                >
                  view
                </a>
              )}
            </li>
          ))}
        </ol>
      </div>
    </aside>
  );
}
