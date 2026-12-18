/**
 * Devnet end-to-end match against the deployed program (ADR 0006, ADR 0011).
 *
 * Plays one staked match between two fresh wallets through the real path: starter cards
 * on Solana, create and join (with delegation), VRF seed on the Ephemeral Rollup, three
 * commit-reveal rounds priced by the MagicBlock oracle, commit-and-undelegate,
 * settlement and the reward claim. It also ensures the program Config exists.
 *
 * Run through Anchor so the funding wallet comes from Anchor.toml, never a command line:
 *   cd anchor && anchor run e2e --provider.cluster devnet
 */

import { readFileSync } from "node:fs";
import {
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  type TransactionInstruction,
} from "@solana/web3.js";
import {
  type LoadoutCard,
  type MatchView,
  advanceIx,
  claimRewardIx,
  claimStarterCardIx,
  commitMoveIx,
  createMatchIx,
  createProfileIx,
  decodeMatch,
  delegateMatchIx,
  fetchConfig,
  fetchOwnedCards,
  fetchProfile,
  finishMatchIx,
  initializeConfigIx,
  joinMatchIx,
  locateMatch,
  requestSeedIx,
  revealMoveIx,
  settleMatchIx,
  updateConfigIx,
} from "../src/chain/client";
import { commitmentHash, randomSalt } from "../src/chain/commitment";
import { PROGRAM_ID, matchPda, programFor } from "../src/chain/program";
import {
  type TransactionSigner,
  keypairSigner,
  sendInstructions,
} from "../src/chain/tx";
import { DEFAULT_VALIDATOR, ER_VALIDATORS } from "../src/chain/validators";
import { asset, formatPnl, marketEvent, rarity } from "../src/lib/rules";

const BASE_RPC = process.env.E2E_RPC_URL ?? "https://rpc.magicblock.app/devnet";
const METADATA_BASE_URI =
  process.env.E2E_METADATA_BASE_URI ??
  "https://market-clash-game.vercel.app/cards";
const STAKE_LAMPORTS = 10_000_000n;
const WINDOW_SECS = 10;
const PLAYER_FUNDING = 0.12 * LAMPORTS_PER_SOL;
const SESSION_FUNDING = 0.002 * LAMPORTS_PER_SOL;

const walletPath = process.env.ANCHOR_WALLET;
if (!walletPath) {
  throw new Error(
    "ANCHOR_WALLET is not set: run this through `anchor run e2e`.",
  );
}
const funder = Keypair.fromSecretKey(
  Uint8Array.from(JSON.parse(readFileSync(walletPath, "utf8")) as number[]),
);

const base = new Connection(BASE_RPC, "confirmed");
const validator = DEFAULT_VALIDATOR;
const er = new Connection(validator.rpcUrl, {
  commitment: "confirmed",
  wsEndpoint: validator.wsUrl,
});
const program = programFor(base);

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const short = (key: PublicKey) =>
  `${key.toBase58().slice(0, 4)}…${key.toBase58().slice(-4)}`;
const baseTx = (sig: string) =>
  `https://explorer.solana.com/tx/${sig}?cluster=devnet`;
const erTx = (sig: string) =>
  `https://explorer.solana.com/tx/${sig}?cluster=custom&customUrl=${encodeURIComponent(validator.rpcUrl)}`;

const report: {
  step: string;
  layer: "solana" | "er";
  signature: string;
  ms: number;
}[] = [];

async function send(
  layer: "solana" | "er",
  step: string,
  signer: TransactionSigner,
  instructions: TransactionInstruction[],
  signers: Keypair[] = [],
): Promise<string> {
  const started = Date.now();
  const signature = await sendInstructions(
    layer === "er" ? er : base,
    signer,
    instructions,
    { signers, executedOnSend: layer === "er" },
  );
  const ms = Date.now() - started;
  report.push({ step, layer, signature, ms });
  console.log(
    `  ✓ ${step} [${layer}, ${ms} ms] ${layer === "er" ? erTx(signature) : baseTx(signature)}`,
  );
  return signature;
}

async function waitFor<T>(
  label: string,
  probe: () => Promise<T | null | undefined>,
  timeoutMs: number,
  intervalMs = 750,
): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = await probe().catch(() => null);
    if (value) return value;
    if (Date.now() > deadline)
      throw new Error(`Timed out waiting for ${label}`);
    await sleep(intervalMs);
  }
}

async function readMatchOnEr(address: PublicKey): Promise<MatchView | null> {
  const info = await er.getAccountInfo(address, "confirmed");
  return info && info.owner.equals(PROGRAM_ID)
    ? decodeMatch(program, address, info.data)
    : null;
}

async function ensureConfig(): Promise<void> {
  const validators = ER_VALIDATORS.map((v) => v.identity);
  const config = await fetchConfig(program, base);
  const admin = keypairSigner(funder);
  if (!config) {
    console.log("Config missing: initializing");
    await send("solana", "initialize_config", admin, [
      await initializeConfigIx(
        program,
        funder.publicKey,
        METADATA_BASE_URI,
        validators,
      ),
    ]);
    return;
  }
  const sameValidators =
    config.allowedValidators.length === validators.length &&
    validators.every((v) => config.allowedValidators.some((c) => c.equals(v)));
  if (config.metadataBaseUri !== METADATA_BASE_URI || !sameValidators) {
    console.log("Config differs: updating");
    await send("solana", "update_config", admin, [
      await updateConfigIx(
        program,
        funder.publicKey,
        METADATA_BASE_URI,
        validators,
      ),
    ]);
  } else {
    console.log(
      `Config ok (${config.matchesCreated} matches, ${config.cardsMinted} cards)`,
    );
  }
}

async function fund(to: PublicKey[], lamports: number): Promise<void> {
  await send(
    "solana",
    `fund ${to.length} account(s)`,
    keypairSigner(funder),
    to.map((toPubkey) =>
      SystemProgram.transfer({
        fromPubkey: funder.publicKey,
        toPubkey,
        lamports,
      }),
    ),
  );
}

async function onboard(name: string, wallet: Keypair): Promise<LoadoutCard[]> {
  const signer = keypairSigner(wallet);
  if (!(await fetchProfile(program, base, wallet.publicKey))) {
    await send("solana", `${name}: create_profile`, signer, [
      await createProfileIx(program, wallet.publicKey),
    ]);
  }
  for (const slot of [0, 1, 2]) {
    const mint = Keypair.generate();
    await send(
      "solana",
      `${name}: claim_starter_card ${slot}`,
      signer,
      [
        await claimStarterCardIx(
          program,
          wallet.publicKey,
          slot,
          mint.publicKey,
        ),
      ],
      [mint],
    );
  }
  const cards = await waitFor(
    `${name}'s cards`,
    async () => {
      const owned = await fetchOwnedCards(program, base, wallet.publicKey);
      return owned.length >= 3 ? owned : null;
    },
    30_000,
  );
  console.log(
    `  ${name} holds ${cards.map((c) => `${asset(c.asset).symbol} ${rarity(c.rarity).name} #${c.serial}`).join(", ")}`,
  );
  return cards
    .slice(0, 3)
    .map((c) => ({ mint: c.mint, tokenAccount: c.tokenAccount }));
}

/** Sends an ER instruction from a session key; funds the key once if the ER needs it. */
async function sendFromSession(
  step: string,
  session: Keypair,
  build: () => Promise<TransactionInstruction>,
  funded: Set<string>,
): Promise<void> {
  try {
    await send("er", step, keypairSigner(session), [await build()]);
  } catch (error) {
    if (funded.has(session.publicKey.toBase58())) throw error;
    console.log(
      `  ! ${step} failed with an unfunded session key: ${String(error)}`,
    );
    console.log("    Funding the session key on Solana and retrying.");
    await fund([session.publicKey], SESSION_FUNDING);
    funded.add(session.publicKey.toBase58());
    await sleep(2_000);
    await send("er", `${step} (funded key)`, keypairSigner(session), [
      await build(),
    ]);
  }
}

async function main(): Promise<void> {
  console.log(
    `Program ${PROGRAM_ID.toBase58()} via ${BASE_RPC}; ER ${validator.rpcUrl}`,
  );
  console.log(
    `Funder ${short(funder.publicKey)}: ${(await base.getBalance(funder.publicKey)) / LAMPORTS_PER_SOL} SOL`,
  );
  await ensureConfig();

  const alice = Keypair.generate();
  const bob = Keypair.generate();
  const sessions = [Keypair.generate(), Keypair.generate()] as const;
  const funded = new Set<string>();
  console.log(
    `Players: alice ${short(alice.publicKey)}, bob ${short(bob.publicKey)}`,
  );
  await fund([alice.publicKey, bob.publicKey], PLAYER_FUNDING);

  const aliceCards = await onboard("alice", alice);
  const bobCards = await onboard("bob", bob);

  const nonce = BigInt(Date.now());
  const matchAccount = matchPda(alice.publicKey, nonce);
  await send("solana", "alice: create_match", keypairSigner(alice), [
    await createMatchIx(program, {
      creator: alice.publicKey,
      nonce,
      windowSecs: WINDOW_SECS,
      stakeLamports: STAKE_LAMPORTS,
      invited: PublicKey.default,
      validator: validator.identity,
      sessionKey: sessions[0].publicKey,
      loadout: aliceCards,
    }),
  ]);
  const created = await locateMatch(base, matchAccount);
  if (!created.data) throw new Error("Match not found after create");
  const matchId = decodeMatch(program, matchAccount, created.data).matchId;

  await send("solana", "bob: join_match + delegate_match", keypairSigner(bob), [
    await joinMatchIx(program, {
      opponent: bob.publicKey,
      matchAccount,
      matchId,
      sessionKey: sessions[1].publicKey,
      loadout: bobCards,
    }),
    await delegateMatchIx(program, bob.publicKey, alice.publicKey, nonce),
  ]);

  const delegatedAt = Date.now();
  await waitFor(
    "delegation on Solana",
    async () =>
      (await locateMatch(base, matchAccount)).location === "delegated",
    30_000,
  );
  await waitFor("match on the ER", () => readMatchOnEr(matchAccount), 30_000);
  console.log(`  match visible on the ER after ${Date.now() - delegatedAt} ms`);

  await sendFromSession(
    "alice/session: request_seed",
    sessions[0],
    () => requestSeedIx(program, sessions[0].publicKey, matchAccount),
    funded,
  );
  const seedAsked = Date.now();
  let game = await waitFor(
    "VRF callback",
    async () => {
      const m = await readMatchOnEr(matchAccount);
      return m && m.status === "active" ? m : null;
    },
    60_000,
  );
  console.log(
    `  VRF seed arrived after ${Date.now() - seedAsked} ms; events: ${game.events.map((e) => marketEvent(e).name).join(", ")}`,
  );

  for (let round = 0; round < 3; round += 1) {
    console.log(`Round ${round + 1}`);
    const moves = [0, 1].map((seat) => ({
      seat,
      card: round,
      direction: Math.random() < 0.5 ? 0 : 1,
      salt: randomSalt(),
    }));
    for (const move of moves) {
      const session = sessions[move.seat as 0 | 1];
      const hash = await commitmentHash(
        matchAccount,
        round,
        move.seat,
        move.card,
        move.direction,
        move.salt,
      );
      await sendFromSession(
        `seat ${move.seat}: commit_move`,
        session,
        () =>
          commitMoveIx(program, session.publicKey, matchAccount, round, hash),
        funded,
      );
    }
    game = await waitFor(
      "price window",
      async () => {
        const m = await readMatchOnEr(matchAccount);
        return m && m.phase === "window" ? m : null;
      },
      10_000,
    );
    const waitMs = game.windowEnd * 1000 - Date.now() + 1_500;
    console.log(
      `  window open until ${new Date(game.windowEnd * 1000).toISOString()}; waiting ${Math.max(0, waitMs)} ms`,
    );
    if (waitMs > 0) await sleep(waitMs);
    for (const move of moves) {
      const session = sessions[move.seat as 0 | 1];
      await sendFromSession(
        `seat ${move.seat}: reveal_move`,
        session,
        () =>
          revealMoveIx(program, session.publicKey, matchAccount, {
            round,
            card: move.card,
            direction: move.direction,
            salt: move.salt,
          }),
        funded,
      );
    }
    game = await waitFor(
      "round result",
      async () => {
        const m = await readMatchOnEr(matchAccount);
        return m && (m.round > round || m.status === "finished") ? m : null;
      },
      10_000,
    ).catch(async () => {
      await send("er", "advance (crank)", keypairSigner(sessions[0]), [
        await advanceIx(program, sessions[0].publicKey, matchAccount),
      ]);
      return waitFor(
        "round result after crank",
        async () => {
          const m = await readMatchOnEr(matchAccount);
          return m && (m.round > round || m.status === "finished") ? m : null;
        },
        10_000,
      );
    });
    for (const seat of [0, 1]) {
      const mv = game.moves[seat]?.[round];
      const card = game.loadouts[seat]?.[mv?.card ?? 0];
      const a = card ? asset(card.asset) : undefined;
      const start = card ? game.startPrices[round]?.[card.asset] : undefined;
      const end = card ? game.endPrices[round]?.[card.asset] : undefined;
      console.log(
        `  seat ${seat}: ${a?.symbol} ${mv?.direction === 0 ? "long" : "short"} ${start} → ${end} = ${formatPnl(game.roundPnl[seat]?.[round] ?? 0)}`,
      );
    }
  }

  if (game.status !== "finished")
    throw new Error(`Expected a finished match, got ${game.status}`);
  console.log(
    `Result: totals ${game.totals.map(formatPnl).join(" vs ")}, winner seat ${game.winner}`,
  );

  await sendFromSession(
    "finish_match (commit + undelegate)",
    sessions[0],
    () => finishMatchIx(program, sessions[0].publicKey, matchAccount),
    funded,
  );
  const undelegateAsked = Date.now();
  const settledView = await waitFor(
    "match back on Solana",
    async () => {
      const located = await locateMatch(base, matchAccount);
      return located.location === "base" && located.data
        ? decodeMatch(program, matchAccount, located.data)
        : null;
    },
    90_000,
    1_500,
  );
  console.log(
    `  match back on Solana after ${Date.now() - undelegateAsked} ms (status ${settledView.status})`,
  );

  const before = await Promise.all([
    base.getBalance(alice.publicKey),
    base.getBalance(bob.publicKey),
  ]);
  await send("solana", "settle_match", keypairSigner(alice), [
    await settleMatchIx(program, alice.publicKey, matchAccount, [
      alice.publicKey,
      bob.publicKey,
    ]),
  ]);
  const after = await Promise.all([
    base.getBalance(alice.publicKey),
    base.getBalance(bob.publicKey),
  ]);
  console.log(
    `  payouts: alice ${(after[0] - before[0]) / LAMPORTS_PER_SOL} SOL, bob ${(after[1] - before[1]) / LAMPORTS_PER_SOL} SOL`,
  );

  if (game.winner < 2) {
    const winner = game.winner === 0 ? alice : bob;
    const mint = Keypair.generate();
    await send(
      "solana",
      "claim_reward",
      keypairSigner(winner),
      [
        await claimRewardIx(
          program,
          winner.publicKey,
          matchAccount,
          mint.publicKey,
        ),
      ],
      [mint],
    );
  }

  const profiles = await Promise.all([
    fetchProfile(program, base, alice.publicKey),
    fetchProfile(program, base, bob.publicKey),
  ]);
  console.log(
    `Ratings: alice ${profiles[0]?.rating}, bob ${profiles[1]?.rating}`,
  );
  console.log(`Session keys needed funding: ${funded.size > 0 ? "yes" : "no"}`);
  console.log(`Match ${matchAccount.toBase58()}`);

  // Return what is left to the funder; the players were throwaway wallets.
  for (const wallet of [alice, bob, ...sessions]) {
    const balance = await base.getBalance(wallet.publicKey);
    const lamports = balance - 5_000;
    if (lamports > 0) {
      await send(
        "solana",
        `sweep ${short(wallet.publicKey)}`,
        keypairSigner(wallet),
        [
          SystemProgram.transfer({
            fromPubkey: wallet.publicKey,
            toPubkey: funder.publicKey,
            lamports,
          }),
        ],
      );
    }
  }

  const erTimes = report.filter((r) => r.layer === "er").map((r) => r.ms);
  const solanaTimes = report
    .filter((r) => r.layer === "solana")
    .map((r) => r.ms);
  const median = (xs: number[]) =>
    [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] ?? 0;
  console.log(
    `Median confirm: ER ${median(erTimes)} ms over ${erTimes.length} tx; Solana ${median(solanaTimes)} ms over ${solanaTimes.length} tx`,
  );
}

main().then(
  () => process.exit(0),
  (error: unknown) => {
    console.error(error);
    process.exit(1);
  },
);
