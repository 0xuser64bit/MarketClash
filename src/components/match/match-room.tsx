"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import {
  Keypair,
  PublicKey,
  type TransactionInstruction,
} from "@solana/web3.js";
import Link from "next/link";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { revealableMove } from "@/chain/autopilot";
import {
  type MatchView,
  claimRewardIx,
  commitMoveIx,
  fetchProfile,
  rewardEligible,
  rotateSessionKeyIx,
  settleMatchIx,
} from "@/chain/client";
import { commitmentHash, randomSalt } from "@/chain/commitment";
import {
  BlockhashCache,
  baseConnection,
  erConnection,
} from "@/chain/connections";
import { canJoin } from "@/chain/lobby";
import {
  type StoredMove,
  loadMoves,
  loadSession,
  saveMove,
  sessionRecord,
  setSessionKey,
} from "@/chain/session";
import { keypairSigner, sendInstructions } from "@/chain/tx";
import { DEFAULT_VALIDATOR, validatorByIdentity } from "@/chain/validators";
import { GameHost } from "@/components/game/game-host";
import { useActivity } from "@/components/hooks/use-activity";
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
import { Button, buttonClass } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Notice } from "@/components/ui/notice";
import { SigningNote } from "@/components/ui/signing-note";
import { shortKey, WalletButton } from "@/components/wallet/wallet-button";
import { env } from "@/env";
import type { ArenaIntent } from "@/game/arena-state";
import { formatSol } from "@/lib/format";
import { type Direction, RULES } from "@/lib/rules";
import { defaultLabels, playedMask, toArenaState } from "./arena-model";
import { MoveTicket } from "./move-ticket";
import { ProofPanel } from "./proof-panel";
import { ResultSlip } from "./result-slip";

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
  const refreshMatch = live.refresh;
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
    if (publicKey) {
      for (const s of [0, 1] as const) {
        if (match.players[s].equals(publicKey)) return s;
      }
      // A connected wallet that is not a player is a spectator, never a seat via a
      // stale session key left in this browser by another wallet.
      return null;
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
  const roundKey = match
    ? `${match.address.toBase58()}:${match.status}:${match.round}`
    : "";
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
      await Promise.all([refreshMatch(), players.refresh()]);
    });

  const claim = () =>
    run("claim", async () => {
      if (!match) return;
      const wallet = requireSigner(signer);
      const mint = Keypair.generate();
      // The winner's settle and reward claim go in one transaction: one signature,
      // one confirmation, and no second wait for a settle refresh before claiming.
      const instructions: TransactionInstruction[] = [];
      if (!match.settled) {
        instructions.push(
          await settleMatchIx(
            program,
            wallet.publicKey,
            match.address,
            match.players,
          ),
        );
      }
      instructions.push(
        await claimRewardIx(
          program,
          wallet.publicKey,
          match.address,
          mint.publicKey,
        ),
      );
      await track(
        match.settled ? "Claim reward card" : "Settle and claim reward card",
        null,
        async () =>
          sendInstructions(baseConnection(), wallet, instructions, {
            signers: [mint],
          }),
      );
      await Promise.all([refreshMatch(), players.refresh()]);
    });

  const onIntent = useCallback(
    (intent: ArenaIntent) => {
      if (intent.type !== "select-card" || !match || seat === null) return;
      if (playedMask(match, seat).has(intent.index)) return;
      setSelectedCard(intent.index);
    },
    [match, seat, setSelectedCard],
  );

  // The move this browser committed for the current round: the stored candidate whose
  // hash matches the onchain commitment, not merely the newest retry.
  const commitmentKey =
    match && seat !== null ? Array.from(match.commitments[seat]).join(",") : "";
  const localMoveKey = match
    ? `${match.address.toBase58()}:${match.round}:${seat ?? "x"}:${commitmentKey}:${storedSession ?? ""}`
    : "";
  const [matchedMove, setMatchedMove] = useState<{
    readonly key: string;
    readonly move: StoredMove;
  } | null>(null);
  useEffect(() => {
    if (!match || seat === null || !storedSession) return;
    const candidates = loadMoves(
      window.localStorage,
      match.address,
      match.round,
    );
    if (candidates.length === 0) return;
    let cancelled = false;
    void revealableMove(match, seat, candidates)
      .then((move) => {
        if (!cancelled && move) setMatchedMove({ key: localMoveKey, move });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [match, seat, storedSession, localMoveKey]);
  const localMove = matchedMove?.key === localMoveKey ? matchedMove.move : null;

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
    return (
      <Missing
        title="That is not a match address."
        body="Match links end in a Solana address. This one could not be read."
      />
    );
  }
  if (live.location === "loading") {
    return (
      <p aria-live="polite" className="text-ink-3">
        Finding the match on Solana…
      </p>
    );
  }
  if (!match) {
    return (
      <Missing
        title="No such match."
        body="Nothing lives at this address. The match may have been cancelled before anyone joined."
      />
    );
  }

  const canCommit =
    actionable &&
    seat !== null &&
    match.status === "active" &&
    match.phase === "commit" &&
    !match.committed[seat];
  const played = seat === null ? new Set<number>() : playedMask(match, seat);
  const timeLeft =
    match.status === "active" && clock.now !== null
      ? Math.max(
          0,
          Math.ceil(
            (match.phase === "window" ? match.windowEnd : match.phaseDeadline) -
              clock.now,
          ),
        )
      : null;
  const backOnSolana = live.location === "base";
  const isWinner = seat !== null && match.winner === seat;
  const walletIsPlayer =
    seat !== null &&
    publicKey !== null &&
    match.players[seat].equals(publicKey);
  const names = defaultLabels(match, houseBot).names;
  const invitedBot =
    houseBot !== undefined && match.invited.toBase58() === houseBot;

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 border-b border-line pb-4">
        <div className="flex items-baseline gap-4">
          <Link
            href="/play"
            className="text-sm text-ink-3 no-underline hover:text-ink"
          >
            ← Lobby
          </Link>
          <p className="font-serif text-2xl leading-tight">
            Match No. {match.matchId.toString()}
          </p>
        </div>
        <p className="text-sm text-ink-3">
          Best of {RULES.rounds} ·{" "}
          <span className="figure text-ink-2">{match.windowSecs} s</span>{" "}
          windows ·{" "}
          <span className="text-ink-2">
            {match.stakeLamports > 0n
              ? `${formatSol(match.stakeLamports)} each`
              : "free"}
          </span>
        </p>
      </header>
      <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-[minmax(0,1fr)_22rem]">
        {/* The arena is 4:3; cap its width so it fits the viewport height. */}
        <div className="mx-auto w-full max-w-[calc((100vh-190px)*4/3)] lg:sticky lg:top-6">
          <GameHost state={arena} onIntent={onIntent} label="Match arena" />
        </div>
        <div className="flex flex-col gap-12">
          {seat !== null &&
            actionable &&
            !sessionValid &&
            match.status !== "open" &&
            !backOnSolana && (
              <Notice
                tone="attention"
                title="This browser cannot sign moves for you"
              >
                <p>
                  Moves are signed by a session key kept in the browser that
                  created or joined the match, and this one does not hold it.
                </p>
                <div className="mt-3 flex flex-col gap-2">
                  {walletIsPlayer ? (
                    <>
                      <div>
                        <Button
                          variant="secondary"
                          onClick={() => void restoreControls()}
                          disabled={busy === "restore"}
                        >
                          {busy === "restore"
                            ? "Waiting for wallet…"
                            : "Restore controls here"}
                        </Button>
                      </div>
                      <SigningNote
                        payer={shortKey(publicKey.toBase58())}
                        effect="Replaces this seat’s session key on the Ephemeral Rollup (no fee there)."
                      />
                    </>
                  ) : (
                    <div>
                      <WalletButton variant="secondary" />
                    </div>
                  )}
                </div>
              </Notice>
            )}

          {canCommit && sessionValid && (
            <MoveTicket
              round={match.round}
              rounds={RULES.rounds}
              cards={match.loadouts[seat] ?? []}
              played={played}
              card={selectedCard}
              onCard={setSelectedCard}
              direction={direction}
              onDirection={setDirection}
              onLockIn={() => void lockIn()}
              busy={busy === "commit"}
              secondsLeft={timeLeft}
            />
          )}

          {match.status === "open" && (
            <section
              aria-labelledby="waiting-title"
              className="flex flex-col gap-4"
            >
              <h2
                id="waiting-title"
                className="border-b border-line pb-3 font-serif text-2xl leading-tight"
              >
                Waiting for an opponent
              </h2>
              <p className="text-sm leading-relaxed text-ink-2">
                {match.invited.equals(PublicKey.default)
                  ? "Listed in the lobby: anyone with three cards can take the seat."
                  : invitedBot
                    ? "Invited the house bot. It usually joins within a few seconds."
                    : `Invite-only: reserved for ${shortKey(match.invited.toBase58())}.`}
              </p>
              {canJoin(match, publicKey) && (
                <div>
                  <Button size="lg" onClick={() => setJoining(true)}>
                    Join this match
                  </Button>
                </div>
              )}
              {!publicKey && (
                <div>
                  <WalletButton />
                </div>
              )}
            </section>
          )}

          {(match.status === "finished" || match.status === "voided") && (
            <ResultSlip match={match} seat={seat} names={names}>
              {!backOnSolana ? (
                isWinner &&
                walletIsPlayer &&
                !match.rewardClaimed &&
                match.status === "finished" &&
                rewardEligible(match) ? (
                  <div className="flex flex-col gap-4 rounded-sm border border-gold/45 bg-gold/10 p-4">
                    <div className="flex flex-col gap-1">
                      <p className="caps text-gold">Reward unlocked</p>
                      <p className="text-sm leading-relaxed text-ink-2">
                        Returning the result to Solana. Your claim unlocks the
                        moment it lands.
                      </p>
                    </div>
                    <Button size="lg" className="w-full" disabled>
                      Finalizing on Solana…
                    </Button>
                  </div>
                ) : (
                  <div
                    aria-live="polite"
                    className="flex flex-col gap-2 rounded-sm border border-line bg-ground p-4"
                  >
                    <p className="caps">Finalizing</p>
                    <p className="text-sm leading-relaxed text-ink-2">
                      {match.status === "voided"
                        ? "Returning the voided match to Solana. Settlement unlocks in a moment."
                        : "Returning the result to Solana. Settlement unlocks in a moment."}
                    </p>
                  </div>
                )
              ) : !match.settled ? (
                isWinner &&
                walletIsPlayer &&
                match.status === "finished" &&
                rewardEligible(match) ? (
                  <div className="flex flex-col gap-4 rounded-sm border border-gold/45 bg-gold/10 p-4">
                    <div className="flex flex-col gap-1">
                      <p className="caps text-gold">Reward unlocked</p>
                      <p className="text-sm leading-relaxed text-ink-2">
                        Settle the match and mint your reward card in one
                        transaction. Its asset and rarity are fixed by this
                        match’s VRF seed.
                      </p>
                    </div>
                    <Button
                      size="lg"
                      className="w-full"
                      onClick={() => void claim()}
                      disabled={busy === "claim"}
                    >
                      {busy === "claim"
                        ? "Waiting for wallet…"
                        : "Claim reward card"}
                    </Button>
                    <SigningNote
                      payer={shortKey(publicKey.toBase58())}
                      effect={
                        match.stakeLamports > 0n
                          ? `Settles the match, pays the ${formatSol(match.stakeLamports * 2n)} pot, records ratings and mints a reward card in one transaction.`
                          : "Settles the match, records ratings and mints a reward card in one transaction."
                      }
                    />
                  </div>
                ) : (
                  <div className="flex flex-col gap-3">
                    <p className="text-sm leading-relaxed text-ink-2">
                      {match.status === "voided"
                        ? match.stakeLamports > 0n
                          ? "The match was voided. Settling refunds both stakes and changes no ratings."
                          : "The match was voided. Settling closes it out; no ratings change."
                        : `The final state is back on Solana. Settling ${
                            match.stakeLamports > 0n
                              ? "pays out the escrow and "
                              : ""
                          }records both ratings.`}
                    </p>
                    {walletIsPlayer ? (
                      <>
                        <div>
                          <Button
                            size="lg"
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
                            match.status === "voided"
                              ? match.stakeLamports > 0n
                                ? `Refunds both ${formatSol(match.stakeLamports)} stakes from the vault; no ratings change.`
                                : "Marks the voided match settled; no ratings change."
                              : match.stakeLamports > 0n
                                ? `Pays the ${formatSol(match.stakeLamports * 2n)} pot from the vault and records ratings.`
                                : "Records the result and both ratings."
                          }
                        />
                      </>
                    ) : (
                      <p className="text-sm text-ink-3">
                        Either player can settle.
                      </p>
                    )}
                  </div>
                )
              ) : (
                <div className="flex flex-col gap-4 text-sm">
                  <p className="text-ink-3">Settled on Solana.</p>
                  {isWinner &&
                    walletIsPlayer &&
                    !match.rewardClaimed &&
                    match.status === "finished" &&
                    rewardEligible(match) && (
                      <div className="flex flex-col gap-4 rounded-sm border border-gold/45 bg-gold/10 p-4">
                        <div className="flex flex-col gap-1">
                          <p className="caps text-gold">Reward unlocked</p>
                          <p className="text-sm leading-relaxed text-ink-2">
                            Your reward card is ready. Its asset and rarity come
                            from this match’s VRF seed (50/30/15/5% Common to
                            Legendary).
                          </p>
                        </div>
                        <Button
                          size="lg"
                          className="w-full"
                          onClick={() => void claim()}
                          disabled={busy === "claim"}
                        >
                          {busy === "claim"
                            ? "Waiting for wallet…"
                            : "Claim reward card"}
                        </Button>
                        <SigningNote
                          payer={shortKey(publicKey.toBase58())}
                          effect="Mints a new card. Its asset and rarity come from this match’s VRF seed (50/30/15/5% Common to Legendary)."
                        />
                      </div>
                    )}
                  {isWinner &&
                    walletIsPlayer &&
                    !match.rewardClaimed &&
                    match.status === "finished" &&
                    !rewardEligible(match) && (
                      <p className="text-ink-3">
                        A reward card needs a decisive match in which both
                        players revealed a move.
                      </p>
                    )}
                  {match.rewardClaimed && (
                    <p className="flex items-center gap-2 text-ink">
                      <span
                        aria-hidden
                        className="size-1.5 shrink-0 rounded-full bg-gold"
                      />
                      {isWinner && walletIsPlayer
                        ? "Reward card claimed. It is in your collection."
                        : "The winner claimed their reward card."}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-3">
                    <Link
                      href="/play"
                      className={buttonClass(
                        isWinner && !match.rewardClaimed
                          ? "secondary"
                          : "primary",
                        "no-underline",
                      )}
                    >
                      Play again
                    </Link>
                    <Link
                      href="/collection"
                      className={buttonClass("quiet", "no-underline")}
                    >
                      Collection
                    </Link>
                  </div>
                </div>
              )}
            </ResultSlip>
          )}

          {Boolean(error) && (
            <p role="alert" className="text-sm leading-relaxed text-loss">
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
      </div>
      {joining && (
        <JoinFromRoom match={match} onClose={() => setJoining(false)} />
      )}
    </div>
  );
}

/** A dead end with one way out. */
function Missing({ title, body }: { title: string; body: string }) {
  return (
    <div role="alert" className="flex max-w-lg flex-col items-start gap-4 py-8">
      <h2 className="font-serif text-3xl leading-tight">{title}</h2>
      <p className="leading-relaxed text-ink-2">{body}</p>
      <Link href="/play" className={buttonClass("secondary", "no-underline")}>
        Back to the lobby
      </Link>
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
  if (!cards.data) {
    return (
      <Modal label="Join" onClose={onClose} className="max-w-md">
        {cards.error ? (
          <div className="flex flex-col gap-4">
            <h2 className="font-serif text-2xl leading-tight">
              Could not read your cards
            </h2>
            <p className="text-sm leading-relaxed text-ink-2">
              Solana did not answer. Your cards are onchain and safe.
            </p>
            <div className="flex flex-wrap gap-3">
              <Button variant="secondary" onClick={() => void cards.refresh()}>
                Try again
              </Button>
              <Button variant="quiet" onClick={onClose}>
                Close
              </Button>
            </div>
          </div>
        ) : (
          <p aria-live="polite" className="text-sm text-ink-3">
            Reading your cards from Solana…
          </p>
        )}
      </Modal>
    );
  }
  if (cards.data.length < RULES.loadoutSize) {
    return (
      <Modal label="Join" onClose={onClose} className="max-w-md">
        <div className="flex flex-col gap-4">
          <h2 className="font-serif text-2xl leading-tight">
            You need three cards to join
          </h2>
          <p className="text-sm leading-relaxed text-ink-2">
            Claim your free starter deck in the lobby first: one signature mints
            SOL, BTC and ETH Commons.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/play"
              className={buttonClass("primary", "no-underline")}
            >
              Go to the lobby
            </Link>
            <Button variant="quiet" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
      </Modal>
    );
  }
  return <JoinDialog match={match} cards={cards.data} onClose={onClose} />;
}
