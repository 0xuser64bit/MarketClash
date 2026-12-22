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
  fetchCard,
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
import { PageGate } from "@/components/site/page-loader";
import { Button, buttonClass } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Notice } from "@/components/ui/notice";
import { SigningNote } from "@/components/ui/signing-note";
import { shortKey, WalletButton } from "@/components/wallet/wallet-button";
import type { ArenaIntent } from "@/game/arena-state";
import { formatSol } from "@/lib/format";
import { HOUSE_BOT_KEYS, isHouseBotKey } from "@/lib/house-bots";
import { type Direction, RULES } from "@/lib/rules";
import { defaultLabels, playedMask, toArenaState } from "./arena-model";
import { Celebration, type CelebrationOutcome } from "./celebration";
import { parseMatchKey } from "./match-key";
import { MoveBar } from "./move-bar";
import { ResultSlip } from "./result-slip";
import { RewardClaim, type RewardStage } from "./reward-claim";

function subscribeStorage(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

/** The live match: arena, move controls, automatic reveals and cranks, settlement and proof. */
export function MatchRoom({ address }: { address: string }) {
  const matchKey = useMemo(() => parseMatchKey(address), [address]);
  const program = useProgram();
  const { publicKey } = useWallet();
  const signer = useSigner();
  const live = useMatch(matchKey);
  const match = live.match;
  const refreshMatch = live.refresh;
  const untilOnBase = live.untilOnBase;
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
  const { track } = useActivity(address);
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
  const [claimStage, setClaimStage] = useState<
    "finalizing" | "claiming" | null
  >(null);
  /** The card this browser just claimed, to show it in place of the sealed one. */
  const [reward, setReward] = useState<{
    readonly match: string;
    readonly asset: number;
    readonly rarity: number;
  } | null>(null);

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
      try {
        // Pressable as soon as the ER shows the win: wait here for the final state to
        // land on Solana (about a second) instead of hiding the button until it does.
        setClaimStage("finalizing");
        const current = await untilOnBase();
        if (current.rewardClaimed) return;
        setClaimStage("claiming");
        const send = async (target: MatchView) => {
          const mint = Keypair.generate();
          // The winner's settle and reward claim go in one transaction: one signature,
          // one confirmation, and no second wait for a settle refresh before claiming.
          const instructions: TransactionInstruction[] = [];
          if (!target.settled) {
            instructions.push(
              await settleMatchIx(
                program,
                wallet.publicKey,
                target.address,
                target.players,
              ),
            );
          }
          instructions.push(
            await claimRewardIx(
              program,
              wallet.publicKey,
              target.address,
              mint.publicKey,
            ),
          );
          await track(
            target.settled
              ? "Claim reward card"
              : "Settle and claim reward card",
            null,
            async () =>
              sendInstructions(baseConnection(), wallet, instructions, {
                signers: [mint],
              }),
          );
          return mint.publicKey;
        };
        let mint: PublicKey;
        try {
          mint = await send(current);
        } catch (err) {
          // The opponent may have settled a moment earlier, which fails the combined
          // transaction: claim alone if that is what happened.
          if (current.settled) throw err;
          const latest = await untilOnBase();
          if (!latest.settled || latest.rewardClaimed) throw err;
          mint = await send(latest);
        }
        // The card's asset and rarity are whatever the program minted: read them back.
        const card = await fetchCard(program, baseConnection(), mint).catch(
          () => null,
        );
        if (card) {
          setReward({
            match: current.address.toBase58(),
            asset: card.asset,
            rarity: card.rarity,
          });
        }
        await Promise.all([refreshMatch(), players.refresh()]);
      } finally {
        setClaimStage(null);
      }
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

  const houseBot = HOUSE_BOT_KEYS;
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
    return <PageGate label="Finding the match on Solana…" />;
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
  const invitedBot = isHouseBotKey(match.invited.toBase58());
  // Read from the ER copy as soon as it finishes: the result is final there, so the
  // reward can be offered before it has returned to Solana.
  const rewardable =
    isWinner &&
    walletIsPlayer &&
    match.status === "finished" &&
    rewardEligible(match);
  const claimedHere =
    reward !== null && reward.match === match.address.toBase58()
      ? reward
      : null;
  const rewardStage: RewardStage = match.rewardClaimed
    ? "claimed"
    : (claimStage ?? "ready");
  // The weather at the whistle: confetti for the winner (and the crowd), drizzle
  // for the loser, quiet for a draw or a void.
  const outcome: CelebrationOutcome =
    match.status !== "finished"
      ? "voided"
      : match.winner === 2
        ? "draw"
        : seat === null || match.winner === seat
          ? "win"
          : "loss";
  const afterLinks = (
    <div className="flex flex-wrap gap-3">
      <Link
        href="/play"
        className={buttonClass(
          rewardable && !match.rewardClaimed ? "secondary" : "primary",
          "no-underline",
        )}
      >
        Play again
      </Link>
      <Link href="/profile" className={buttonClass("quiet", "no-underline")}>
        Profile
      </Link>
    </div>
  );

  const otherSeat: 0 | 1 | null = seat === null ? null : seat === 0 ? 1 : 0;
  const phasePanel =
    match.status === "active"
      ? match.phase === "window"
        ? {
            label: "Price window",
            title: "Position open",
            body:
              seat === null
                ? "Moves open when the window closes."
                : "Your move is sealed. Scoring when the window closes.",
            timer: "to close",
          }
        : match.phase === "reveal"
          ? {
              label: "Reveal",
              title: "Revealing moves",
              body: "Moves open and the program scores the round.",
              timer: "to reveal",
            }
          : seat !== null && match.committed[seat]
            ? {
                label: "Commit",
                title: "Move locked",
                body:
                  otherSeat !== null && names[otherSeat] === "House bot"
                    ? "Waiting for the house bot."
                    : "Waiting for your opponent.",
                timer: "to commit",
              }
            : {
                label: "Commit",
                title: "Choose your move",
                body:
                  seat === null
                    ? "Both players are choosing a card."
                    : "Pick one of your cards on the board, then call the side.",
                timer: "to commit",
              }
      : match.status === "ready"
        ? {
            label: "Rollup",
            title: "Shuffling the deck",
            body: "Seeding the round on the Ephemeral Rollup.",
            timer: null,
          }
        : match.status === "awaitingSeed"
          ? {
              label: "VRF",
              title: "Rolling market events",
              body: "Drawing this match’s events onchain.",
              timer: null,
            }
          : null;
  const showMoveBar = canCommit && sessionValid;
  const showPhasePanel =
    !showMoveBar &&
    phasePanel !== null &&
    match.status !== "open" &&
    match.status !== "finished" &&
    match.status !== "voided";
  const statusLabel =
    match.status === "open"
      ? "Open"
      : match.status === "finished"
        ? "Final"
        : match.status === "voided"
          ? "Voided"
          : "Live";

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-line pb-4">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-4 gap-y-1">
          <Link
            href="/play"
            className="text-sm whitespace-nowrap text-ink-3 no-underline hover:text-ink"
          >
            ← Lobby
          </Link>
          <h1 className="font-serif text-2xl leading-tight sm:text-3xl">
            Match No. {match.matchId.toString()}
          </h1>
          <span className="caps flex items-center gap-1.5 self-center">
            {statusLabel === "Live" && (
              <span
                aria-hidden
                className="size-1.5 rounded-full bg-gain motion-safe:animate-pulse"
              />
            )}
            {statusLabel}
          </span>
        </div>
        <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1 text-sm text-ink-3">
          <p>
            Best of {RULES.rounds} ·{" "}
            <span className="figure text-ink-2">{match.windowSecs} s</span>{" "}
            windows ·{" "}
            <span className="text-ink-2">
              {match.stakeLamports > 0n
                ? `${formatSol(match.stakeLamports)} each`
                : "free"}
            </span>
          </p>
          <Link
            href={`/match/${address}/proof`}
            className="text-sm whitespace-nowrap text-ink-3 no-underline hover:text-ink"
          >
            Proof →
          </Link>
        </div>
      </header>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_23rem] lg:gap-6">
        <div className="flex min-w-0 flex-col gap-4">
          <GameHost state={arena} onIntent={onIntent} label="Match arena" />
        </div>

        <aside className="flex min-w-0 flex-col gap-5">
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
                  Moves use the session key kept in the browser that created or
                  joined this match.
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

          {showMoveBar && (
            <MoveBar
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

          {showPhasePanel && phasePanel && (
            <section
              aria-labelledby="phase-title"
              className="flex flex-col gap-4 rounded-sm border border-line-strong bg-ground p-5 shadow-card"
            >
              <header className="flex items-end justify-between gap-3 border-b border-line pb-4">
                <div className="flex flex-col gap-1">
                  <p className="caps">{phasePanel.label}</p>
                  <h2
                    id="phase-title"
                    className="font-serif text-2xl leading-tight"
                  >
                    {phasePanel.title}
                  </h2>
                </div>
                {phasePanel.timer !== null && timeLeft !== null && (
                  <p className="flex shrink-0 flex-col items-end gap-0.5">
                    <span
                      className={`figure text-2xl leading-none tabular-nums ${
                        timeLeft <= 5 ? "text-loss" : "text-ink"
                      }`}
                    >
                      {timeLeft}
                      <span className="text-sm text-ink-3"> s</span>
                    </span>
                    <span className="caps">{phasePanel.timer}</span>
                  </p>
                )}
              </header>
              <p className="text-sm leading-relaxed text-ink-2">
                {phasePanel.body}
              </p>
            </section>
          )}

          {match.status === "open" && (
            <section
              aria-labelledby="waiting-title"
              className="flex flex-col gap-4 rounded-sm border border-line-strong bg-ground p-5 shadow-card"
            >
              <div className="flex flex-col gap-1">
                <p className="caps">Seat open</p>
                <h2
                  id="waiting-title"
                  className="font-serif text-2xl leading-tight"
                >
                  Waiting for an opponent
                </h2>
              </div>
              <div aria-hidden className="flex gap-1.5">
                {[0, 1, 2].map((i) => (
                  <span
                    key={i}
                    className={`h-14 w-10 rounded-[5px] border border-gold/40 bg-paper-ink shadow-card motion-safe:animate-deal ${
                      i === 1 ? "-translate-y-1.5" : ""
                    }`}
                    style={{
                      animationDelay: `${80 + i * 90}ms`,
                      backgroundImage:
                        "repeating-linear-gradient(45deg, rgb(232 195 116 / 0.14) 0 1px, transparent 1px 5px)",
                    }}
                  />
                ))}
              </div>
              <p className="text-sm leading-relaxed text-ink-2">
                {match.invited.equals(PublicKey.default)
                  ? houseBot.length > 0 && match.stakeLamports === 0n
                    ? "Anyone with three cards can take the seat. The house bot steps in if nobody does."
                    : "Anyone with three cards can take the seat."
                  : invitedBot
                    ? "The house bot is on its way to the table."
                    : `Invited wallet only · ${shortKey(match.invited.toBase58())}`}
              </p>
              {canJoin(match, publicKey) && (
                <div>
                  <Button
                    size="lg"
                    className="w-full"
                    onClick={() => setJoining(true)}
                  >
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
            <>
              <Celebration
                outcome={outcome}
                seedKey={match.address.toBase58()}
              />
              <div className="animate-reward-pop">
                <ResultSlip match={match} seat={seat} names={names}>
                  {rewardable ? (
                    <>
                      <RewardClaim
                        stage={rewardStage}
                        returning={!backOnSolana}
                        card={claimedHere}
                        onClaim={() => void claim()}
                        note={
                          <SigningNote
                            payer={shortKey(publicKey.toBase58())}
                            effect={
                              match.settled
                                ? "Mints a new card from this match’s VRF seed."
                                : match.stakeLamports > 0n
                                  ? `Settles the match, pays the ${formatSol(match.stakeLamports * 2n)} pot, records ratings and mints a reward card in one transaction.`
                                  : "Settles the match, records ratings and mints a reward card in one transaction."
                            }
                          />
                        }
                      />
                      {match.rewardClaimed && afterLinks}
                    </>
                  ) : !backOnSolana ? (
                    <div className="flex flex-col gap-1 border-t border-line pt-3">
                      <p className="caps">Finalizing</p>
                      <p className="text-sm leading-relaxed text-ink-2">
                        {match.status === "voided"
                          ? "Returning the voided match to Solana…"
                          : "Returning the result to Solana…"}
                      </p>
                    </div>
                  ) : !match.settled ? (
                    <div className="flex flex-col gap-3 border-t border-line pt-4">
                      <p className="text-sm leading-relaxed text-ink-2">
                        {match.status === "voided"
                          ? match.stakeLamports > 0n
                            ? "The match was voided. Settling refunds both stakes and changes no ratings."
                            : "The match was voided. Settling closes it out; no ratings change."
                          : match.stakeLamports > 0n
                            ? "Settle to pay out the escrow and record both ratings."
                            : "Settle to record the result and both ratings."}
                      </p>
                      {walletIsPlayer ? (
                        <>
                          <div>
                            <Button
                              size="lg"
                              className="w-full"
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
                  ) : (
                    <div className="flex flex-col gap-4 border-t border-line pt-4 text-sm">
                      <p className="flex items-center gap-2 text-ink-2">
                        <span
                          aria-hidden
                          className="size-1.5 shrink-0 rounded-full bg-gain"
                        />
                        Settled on Solana.
                      </p>
                      {isWinner &&
                        walletIsPlayer &&
                        !match.rewardClaimed &&
                        match.status === "finished" && (
                          <p className="text-ink-3">
                            A reward card needs a decisive match in which both
                            players revealed a move.
                          </p>
                        )}
                      {match.rewardClaimed && (
                        <p className="flex items-center gap-2 text-ink-2">
                          <span
                            aria-hidden
                            className="size-1.5 shrink-0 rounded-full bg-gold"
                          />
                          The winner claimed their reward card.
                        </p>
                      )}
                      {afterLinks}
                    </div>
                  )}
                </ResultSlip>
              </div>
            </>
          )}

          {Boolean(error) && (
            <p role="alert" className="text-sm leading-relaxed text-loss">
              {userMessage(error)}
            </p>
          )}
        </aside>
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
