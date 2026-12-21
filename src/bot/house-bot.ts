/**
 * The house bot service (ADR 0012): an always-on devnet opponent. It is an ordinary
 * player, not an authority: it signs with its own wallet and the per-match session keys
 * it registers, sends the same instructions a browser does, and the program decides
 * every outcome. It never joins a staked match and refuses to run off devnet.
 */

import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import {
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  type PublicKey,
  type TransactionInstruction,
} from "@solana/web3.js";
import {
  AUTO_RETRY_MS,
  AttemptGate,
  autoActionIx,
  planAutoAction,
} from "@/chain/autopilot";
import {
  type MatchView,
  type OwnedCard,
  claimRewardIx,
  commitMoveIx,
  decodeMatch,
  fetchMatches,
  fetchOwnedCards,
  fetchProfile,
  locateMatch,
  rewardEligible,
  settleMatchIx,
  watchMatches,
} from "@/chain/client";
import { DEVNET_GENESIS_HASH } from "@/chain/cluster";
import { commitmentHash, randomSalt } from "@/chain/commitment";
import { BlockhashCache, clockOffset, erConnection } from "@/chain/connections";
import { requestDevnetSol } from "@/chain/faucet";
import { joinMatch } from "@/chain/lobby";
import { missingStarters, onboard } from "@/chain/onboarding";
import { fetchPrices } from "@/chain/oracle";
import {
  type MarketClashProgram,
  PROGRAM_ID,
  programFor,
} from "@/chain/program";
import {
  forgetMatch,
  loadMove,
  loadMoves,
  loadSession,
  saveMove,
  sessionMatchKeys,
} from "@/chain/session";
import { keypairSigner, sendInstructions } from "@/chain/tx";
import {
  DEFAULT_VALIDATOR,
  type ErValidator,
  validatorByIdentity,
} from "@/chain/validators";
import { serializeError } from "@/lib/errors";
import { type Logger, createLogger } from "@/lib/logger";
import { ASSETS, DIRECTION_LONG, RULES } from "@/lib/rules";
import type { BotConfig } from "./config";
import { FileStore } from "./file-store";
import {
  PriceTracker,
  chooseLoadout,
  chooseMove,
  commitDue,
  joinCandidates,
  shouldAttemptJoin,
  shouldSettle,
  thinkSecs,
} from "./strategy";

const TICK_MS = 500;
const SCAN_MS = 1_000;
const PRICE_MS = 2_000;
const UPKEEP_MS = 300_000;
const CLOCK_SYNC_MS = 15_000;
const CARDS_TTL_MS = 60_000;
/** After a failed join, leave that match alone for this long. */
const JOIN_BACKOFF_MS = 5_000;
/**
 * The bot plays many matches concurrently; a direct invitation is bounded only by
 * this pool. Open seats are also limited to one per creator.
 */
const MAX_ACTIVE_MATCHES = 12;

/** An RPC URL without its query string or credentials, for logs. */
export function redactUrl(url: string): string {
  try {
    const parsed = new URL(url);
    return `${parsed.protocol}//${parsed.host}${parsed.pathname}`;
  } catch {
    return "(invalid URL)";
  }
}

/** Loads the bot's keypair, creating it (mode 600) only when asked to. */
export function loadBotKeypair(
  path: string,
  create: boolean,
  log: Logger,
): Keypair {
  if (!existsSync(path)) {
    if (!create) {
      throw new Error(
        `No keypair at ${path}; set HOUSE_BOT_CREATE=1 to create one.`,
      );
    }
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
    const fresh = Keypair.generate();
    writeFileSync(path, JSON.stringify([...fresh.secretKey]), { mode: 0o600 });
    log.info("Created a new house bot keypair", {
      publicKey: fresh.publicKey.toBase58(),
    });
  }
  chmodSync(path, 0o600);
  return Keypair.fromSecretKey(
    Uint8Array.from(JSON.parse(readFileSync(path, "utf8")) as number[]),
  );
}

interface ErState {
  readonly connection: Connection;
  readonly blockhashes: BlockhashCache;
  offset: number;
  syncedAt: number;
}

export class HouseBot {
  private readonly log: Logger;
  private readonly bot: Keypair;
  private readonly base: Connection;
  private readonly program: MarketClashProgram;
  private readonly store: FileStore;
  private readonly prices = new PriceTracker();
  private readonly gate = new AttemptGate();
  private readonly ers = new Map<string, ErState>();
  private readonly failedJoins = new Map<string, number>();
  /** Matches with a join in flight, so a push and a scan never join twice. */
  private readonly joining = new Set<string>();
  private readonly baseBlockhashes: BlockhashCache;
  private readonly thinkSecs = new Map<string, number>();
  private cards: { readonly cards: OwnedCard[]; readonly at: number } | null =
    null;
  private cardsPending: Promise<OwnedCard[]> | null = null;
  /** Creator of each match the bot is in, by match address. */
  private readonly opponents = new Map<string, string>();
  /** Set while the loop runs, so a seat blocked on missing cards can wake upkeep. */
  private nudgeUpkeep: (() => void) | null = null;
  private upkeepAt = 0;
  private stopped = false;

  constructor(private readonly config: BotConfig) {
    this.log = createLogger({
      level: config.logLevel,
      bindings: { service: "house-bot" },
    });
    this.bot = loadBotKeypair(
      config.keypairPath,
      config.createKeypair,
      this.log,
    );
    mkdirSync(config.dataDir, { recursive: true, mode: 0o700 });
    this.store = new FileStore(join(config.dataDir, "sessions.json"));
    this.base = new Connection(config.rpcUrl, "confirmed");
    this.program = programFor(this.base);
    this.baseBlockhashes = new BlockhashCache(this.base, 10_000);
  }

  get publicKey(): PublicKey {
    return this.bot.publicKey;
  }

  stop(): void {
    this.stopped = true;
  }

  async run(): Promise<void> {
    this.log.info("House bot starting", {
      publicKey: this.bot.publicKey.toBase58(),
      rpc: redactUrl(this.config.rpcUrl),
      openAfterSecs: this.config.openAfterSecs,
    });
    const genesis = await this.base.getGenesisHash();
    if (genesis !== DEVNET_GENESIS_HASH) {
      throw new Error(
        `The house bot only runs on devnet; ${redactUrl(this.config.rpcUrl)} serves genesis ${genesis}.`,
      );
    }
    // Invitations arrive by websocket the moment they confirm; the scan below stays as
    // the fallback for a dropped socket and for untaken open matches. Start listening
    // first and run upkeep alongside: a slow balance read or faucet request must not
    // keep a waiting player's invitation unheard.
    let upkeeping = false;
    const upkeepNow = () => {
      if (upkeeping) return;
      upkeeping = true;
      this.upkeepAt = Date.now();
      void this.upkeep()
        .catch((err: unknown) =>
          this.log.warn("Upkeep failed", { err: serializeError(err) }),
        )
        .finally(() => {
          upkeeping = false;
        });
    };
    this.nudgeUpkeep = upkeepNow;
    const unwatch = watchMatches(
      this.program,
      this.base,
      { status: "open", invited: this.bot.publicKey },
      (match) => {
        const candidates = joinCandidates(
          [match],
          this.bot.publicKey,
          Date.now() / 1000,
          this.config.openAfterSecs,
        );
        for (const candidate of candidates) {
          void this.tryJoin(candidate).catch((err: unknown) =>
            this.log.warn("Join failed", { err: serializeError(err) }),
          );
        }
      },
    );
    upkeepNow();
    try {
      let lastScan = 0;
      let lastPrices = 0;
      let lastUpkeep = Date.now();
      let scanning = false;
      let sampling = false;
      while (!this.stopped) {
        const started = Date.now();
        // Lobby reads and price samples run alongside the match loop, never in front of
        // it: a slow RPC on one must not delay joining a waiting player or a reveal.
        if (started - lastPrices >= PRICE_MS && !sampling) {
          lastPrices = started;
          sampling = true;
          void this.samplePrices().finally(() => {
            sampling = false;
          });
        }
        if (started - lastScan >= SCAN_MS && !scanning) {
          lastScan = started;
          scanning = true;
          void this.scan()
            .catch((err: unknown) =>
              this.log.warn("Lobby scan failed", { err: serializeError(err) }),
            )
            .finally(() => {
              scanning = false;
            });
        }
        if (started - lastUpkeep >= UPKEEP_MS && !upkeeping) {
          lastUpkeep = started;
          upkeepNow();
        }
        await Promise.all(
          sessionMatchKeys(this.store).map((address) =>
            this.drive(address).catch((err: unknown) =>
              this.log.warn("Match step failed", {
                match: address.toBase58(),
                err: serializeError(err),
              }),
            ),
          ),
        );
        const elapsed = Date.now() - started;
        await new Promise((r) =>
          setTimeout(r, Math.max(50, TICK_MS - elapsed)),
        );
      }
    } finally {
      this.nudgeUpkeep = null;
      unwatch();
    }
    this.log.info("House bot stopped");
  }

  /** Keeps the bot funded and holding a full loadout. */
  private async upkeep(): Promise<void> {
    const balance = await this.base.getBalance(this.bot.publicKey);
    if (balance < this.config.minBalanceSol * LAMPORTS_PER_SOL) {
      this.log.info("Balance low; asking the devnet faucet", {
        sol: balance / LAMPORTS_PER_SOL,
      });
      await requestDevnetSol(this.base, this.bot.publicKey).catch(
        (err: unknown) =>
          this.log.warn("Faucet failed", { err: serializeError(err) }),
      );
    }
    const profile = await fetchProfile(
      this.program,
      this.base,
      this.bot.publicKey,
    );
    const cards = await this.botCards(true);
    if (!profile || missingStarters(profile).length > 0) {
      const signature = await onboard(
        this.program,
        keypairSigner(this.bot),
        this.base,
        profile,
      );
      this.cards = null;
      this.log.info("Onboarded", { signature });
    } else if (cards.length < RULES.loadoutSize) {
      this.log.warn("Starter cards are claimed but not all are visible yet", {
        cards: cards.length,
      });
    }
  }

  /** The bot's cards, cached briefly so a lobby scan does not wait on extra RPC reads. */
  private async botCards(force = false): Promise<OwnedCard[]> {
    if (!force && this.cards && Date.now() - this.cards.at < CARDS_TTL_MS) {
      return this.cards.cards;
    }
    if (!this.cardsPending) {
      this.cardsPending = fetchOwnedCards(
        this.program,
        this.base,
        this.bot.publicKey,
      )
        .then((cards) => {
          this.cards = { cards, at: Date.now() };
          return cards;
        })
        .finally(() => {
          this.cardsPending = null;
        });
    }
    return this.cardsPending;
  }

  private async samplePrices(): Promise<void> {
    try {
      const at = Date.now();
      const feeds = await fetchPrices(this.er(DEFAULT_VALIDATOR).connection);
      feeds.forEach((feed, asset) => {
        if (feed) this.prices.record(asset, feed.price, at);
      });
    } catch (err) {
      this.log.debug("Price sample failed", { err: serializeError(err) });
    }
  }

  private async scan(): Promise<void> {
    const open = await fetchMatches(this.program, this.base, {
      status: "open",
    });
    const candidates = joinCandidates(
      open,
      this.bot.publicKey,
      Date.now() / 1000,
      this.config.openAfterSecs,
    );
    // In order, so direct invitations are joined before older open seats.
    for (const match of candidates) await this.tryJoin(match);
  }

  /** Joins `match` unless the bot is full, already in it, or backing off from it. */
  private async tryJoin(match: MatchView): Promise<void> {
    const key = match.address.toBase58();
    const now = Date.now();
    // A bounded load keeps every match the bot plays on time, and one match per
    // creator stops a single wallet from tying the bot up.
    if (this.joining.has(key)) return;
    const active = new Set([
      ...sessionMatchKeys(this.store).map((k) => k.toBase58()),
      ...this.joining,
    ]);
    const gate = shouldAttemptJoin({
      match,
      bot: this.bot.publicKey,
      nowSecs: now / 1000,
      openAfterSecs: this.config.openAfterSecs,
      maxActive: MAX_ACTIVE_MATCHES,
      activeCount: active.size,
      alreadySeated: loadSession(this.store, match.address) !== null,
      creatorBusy: this.busyWith(match.creator),
    });
    if (!gate) return;
    if (now - (this.failedJoins.get(key) ?? 0) < JOIN_BACKOFF_MS) return;
    this.joining.add(key);
    // Claimed for the creator before any await, so a push and a scan cannot seat the
    // bot twice against the same wallet.
    this.opponents.set(key, match.creator.toBase58());
    try {
      const cards = await this.botCards();
      if (cards.length < RULES.loadoutSize) {
        this.opponents.delete(key);
        // A wallet still onboarding (or a fresh worker) gets another try soon.
        if (now - this.upkeepAt > 5_000) this.nudgeUpkeep?.();
        return;
      }
      // The program checks the join, and the RPC preflight returns its logs on failure,
      // so skipping the separate simulation saves a round trip for a waiting player.
      const signature = await joinMatch(
        this.program,
        this.base,
        keypairSigner(this.bot),
        this.store,
        match,
        chooseLoadout(cards, RULES.loadoutSize),
        { simulate: false, getBlockhash: () => this.baseBlockhashes.get() },
      );
      this.log.info("Joined match", {
        match: key,
        signature,
        waitedSecs: Math.round(now / 1000 - match.createdAt),
      });
    } catch (err) {
      this.failedJoins.set(key, now);
      // The join may have landed even though sending reported an error: keep the
      // session key unless the seat is verifiably someone else's.
      if (!(await this.seatedIn(match.address))) this.forget(match.address);
      this.log.warn("Join failed", { match: key, err: serializeError(err) });
    } finally {
      this.joining.delete(key);
    }
  }

  private forget(match: PublicKey): void {
    forgetMatch(this.store, match);
    this.opponents.delete(match.toBase58());
  }

  private busyWith(creator: PublicKey): boolean {
    const wallet = creator.toBase58();
    return [...this.opponents.values()].includes(wallet);
  }

  /** Whether the bot holds a seat in `address` according to Solana (best effort). */
  private async seatedIn(address: PublicKey): Promise<boolean> {
    try {
      const located = await locateMatch(this.base, address);
      if (!located.data) return false;
      const view = decodeMatch(this.program, address, located.data);
      return view.players.some((p) => p.equals(this.bot.publicKey));
    } catch {
      return true; // unknown: keep the key, the drive loop will sort it out
    }
  }

  private er(validator: ErValidator): ErState {
    let state = this.ers.get(validator.id);
    if (!state) {
      const connection = erConnection(validator);
      state = {
        connection,
        blockhashes: new BlockhashCache(connection),
        offset: 0,
        syncedAt: 0,
      };
      this.ers.set(validator.id, state);
    }
    return state;
  }

  /** Chain time on an ER, from a periodically refreshed clock offset. */
  private async erNow(validator: ErValidator): Promise<number> {
    const state = this.er(validator);
    if (Date.now() - state.syncedAt > CLOCK_SYNC_MS) {
      state.offset = await clockOffset(state.connection);
      state.syncedAt = Date.now();
    }
    return Date.now() / 1000 + state.offset;
  }

  private async sendEr(
    validator: ErValidator,
    signer: Keypair,
    ix: TransactionInstruction,
  ): Promise<string> {
    const { connection, blockhashes } = this.er(validator);
    return sendInstructions(connection, keypairSigner(signer), [ix], {
      executedOnSend: true,
      getBlockhash: () => blockhashes.get(),
    });
  }

  private async drive(address: PublicKey): Promise<void> {
    const located = await locateMatch(this.base, address);
    if (located.location === "missing" || !located.data) {
      // Cancelled before the join landed, or closed: nothing left to do.
      if (!(await this.base.getAccountInfo(address))) this.forget(address);
      return;
    }
    const view = decodeMatch(this.program, address, located.data);
    this.opponents.set(address.toBase58(), view.creator.toBase58());
    if (located.location === "base") await this.onBase(view);
    else await this.onEr(view);
  }

  /** Settles a returned match, claims a won reward, then forgets the match. */
  private async onBase(match: MatchView): Promise<void> {
    const key = match.address.toBase58();
    if (match.status === "open" || match.status === "ready") return;
    const seat = match.players.findIndex((p) => p.equals(this.bot.publicKey));
    if (!match.settled) {
      if (!shouldSettle(match, seat, Date.now() / 1000)) return;
      if (!this.gate.tryNow(`settle:${key}`, 5_000)) return;
      const signature = await sendInstructions(
        this.base,
        keypairSigner(this.bot),
        [
          await settleMatchIx(
            this.program,
            this.bot.publicKey,
            match.address,
            match.players,
          ),
        ],
      );
      this.log.info("Settled", { match: key, signature, winner: match.winner });
      return;
    }
    if (
      match.status === "finished" &&
      match.winner === seat &&
      !match.rewardClaimed &&
      rewardEligible(match)
    ) {
      if (!this.gate.tryNow(`claim:${key}`, 5_000)) return;
      const mint = Keypair.generate();
      const signature = await sendInstructions(
        this.base,
        keypairSigner(this.bot),
        [
          await claimRewardIx(
            this.program,
            this.bot.publicKey,
            match.address,
            mint.publicKey,
          ),
        ],
        { signers: [mint] },
      );
      this.cards = null;
      this.log.info("Claimed reward", { match: key, signature });
      return;
    }
    this.forget(match.address);
    this.log.info("Match done", {
      match: key,
      totals: match.totals,
      winner: match.winner,
    });
  }

  private async onEr(snapshot: MatchView): Promise<void> {
    const validator =
      validatorByIdentity(snapshot.validator) ?? DEFAULT_VALIDATOR;
    const info = await this.er(validator).connection.getAccountInfo(
      snapshot.address,
      "processed",
    );
    if (!info?.owner.equals(PROGRAM_ID)) return; // not cloned to the ER yet
    const match = decodeMatch(this.program, snapshot.address, info.data);
    const key = match.address.toBase58();
    const seat = match.players.findIndex((p) => p.equals(this.bot.publicKey));
    const session = loadSession(this.store, match.address);
    if ((seat !== 0 && seat !== 1) || !session) return;
    if (!match.sessionKeys[seat].equals(session.publicKey)) {
      this.log.warn("Session key replaced onchain; leaving the match", {
        match: key,
      });
      this.forget(match.address);
      return;
    }
    const now = await this.erNow(validator);

    if (
      match.status === "active" &&
      match.phase === "commit" &&
      !match.committed[seat] &&
      now <= match.phaseDeadline
    ) {
      await this.commit(validator, match, seat, session, now);
      return;
    }

    const candidates = loadMoves(this.store, match.address, match.round);
    const plan = await planAutoAction({
      match,
      seat,
      now,
      candidates,
    });
    if (!plan) return;
    const { action, move } = plan;
    const gateKey = `${action.kind}:${key}:${match.round}:${match.phase}`;
    if (!this.gate.tryNow(gateKey, AUTO_RETRY_MS[action.kind])) return;
    if (action.kind === "reveal") {
      if (!move) {
        this.log.warn("No stored move matches the commitment", { match: key });
        return;
      }
      // Logged only now: before the reveal the move is secret, even from operators.
      const card = match.loadouts[seat]?.[move.card];
      this.log.info("Revealing", {
        match: key,
        round: match.round,
        asset: card ? ASSETS[card.asset]?.symbol : undefined,
        side: move.direction === DIRECTION_LONG ? "long" : "short",
      });
    }
    const ix = await autoActionIx(
      this.program,
      session.publicKey,
      match.address,
      action,
      move,
    );
    if (!ix) return;
    try {
      await this.sendEr(validator, session, ix);
    } catch (err) {
      // Both players crank the same deadlines, so losing that race is expected (for
      // example, finish after the other side's finish). A failed reveal is the bot's own
      // move: it stays a warning and is retried.
      if (action.kind === "reveal") throw err;
      this.log.debug("Crank not applied", {
        match: key,
        action: action.kind,
        err: serializeError(err),
      });
      return;
    }
    this.log.debug("Sent", {
      match: key,
      action: action.kind,
      round: match.round,
    });
  }

  /** Picks and commits a move after a short, human-like pause (never past the deadline). */
  private async commit(
    validator: ErValidator,
    match: MatchView,
    seat: 0 | 1,
    session: Keypair,
    now: number,
  ): Promise<void> {
    const roundKey = `${match.address.toBase58()}:${match.round}`;
    let think = this.thinkSecs.get(roundKey);
    if (think === undefined) {
      think = thinkSecs(Math.random);
      this.thinkSecs.set(roundKey, think);
    }
    const due = commitDue({
      now,
      opened: match.phaseDeadline - RULES.commitSecs,
      deadline: match.phaseDeadline,
      think,
      opponentCommitted: match.committed[seat === 0 ? 1 : 0],
    });
    if (!due) return;
    if (!this.gate.tryNow(`commit:${roundKey}`, 2_000)) return;

    // Reuse a move already saved for this round (a crash between save and send).
    let move = loadMove(this.store, match.address, match.round);
    if (!move) {
      const used = new Set<number>();
      for (let i = 0; i < RULES.loadoutSize; i += 1) {
        if (match.cardsUsed[seat] & (1 << i)) used.add(i);
      }
      const choice = chooseMove(
        match.loadouts[seat] ?? [],
        used,
        (asset) => this.prices.momentumBp(asset),
        Math.random,
      );
      move = { ...choice, salt: randomSalt() };
      saveMove(this.store, match.address, match.round, move);
    }
    const hash = await commitmentHash(
      match.address,
      match.round,
      seat,
      move.card,
      move.direction,
      move.salt,
    );
    await this.sendEr(
      validator,
      session,
      await commitMoveIx(
        this.program,
        session.publicKey,
        match.address,
        match.round,
        hash,
      ),
    );
    this.thinkSecs.delete(roundKey);
    this.log.info("Committed", {
      match: match.address.toBase58(),
      round: match.round,
    });
  }
}
