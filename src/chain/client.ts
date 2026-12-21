/**
 * market_clash instruction builders and account views. Builders return plain
 * `TransactionInstruction`s with every account named (no RPC lookups), so the caller
 * decides which layer (Solana or the match's Ephemeral Rollup) receives them. Views
 * convert Anchor's BN/enum shapes into plain values so no SDK type leaves src/chain.
 */

import { BN } from "@anchor-lang/core";
import {
  DELEGATION_PROGRAM_ID,
  MAGIC_CONTEXT_ID,
  MAGIC_PROGRAM_ID,
  delegateBufferPdaFromDelegatedAccountAndOwnerProgram,
  delegationMetadataPdaFromDelegatedAccount,
  delegationRecordPdaFromDelegatedAccount,
} from "@magicblock-labs/ephemeral-rollups-sdk";
import {
  type AccountMeta,
  type Connection,
  PublicKey,
  SYSVAR_SLOT_HASHES_PUBKEY,
  SystemProgram,
  type TransactionInstruction,
} from "@solana/web3.js";
import { serializeError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { FEED_KEYS } from "./oracle";
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  EPHEMERAL_VRF_QUEUE,
  type MarketClashProgram,
  PROGRAM_ID,
  TOKEN_2022_PROGRAM_ID,
  VRF_PROGRAM_ID,
  cardPda,
  cardTokenAccount,
  configPda,
  matchPda,
  mintAuthorityPda,
  profilePda,
  vaultPda,
} from "./program";

const log = logger.child({ scope: "chain" });

export const SEATS = 2;
export const NO_WINNER = 255;
export const DRAW = 2;
export const MOVE_PENDING = 0;
export const MOVE_REVEALED = 1;
export const MOVE_FORFEITED = 2;

/** Pubkey of the VRF requester identity PDA (`#[vrf]` signs with it). */
export const PROGRAM_IDENTITY = PublicKey.findProgramAddressSync(
  [new TextEncoder().encode("identity")],
  PROGRAM_ID,
)[0];

const feedMetas = (): AccountMeta[] =>
  FEED_KEYS.map((pubkey) => ({ pubkey, isSigner: false, isWritable: false }));

/** A loadout card as `create_match` / `join_match` expect it: Card PDA + token account. */
export interface LoadoutCard {
  readonly mint: PublicKey;
  /** The token account holding the card (any Token-2022 account the wallet owns). */
  readonly tokenAccount: PublicKey;
}

function loadoutMetas(cards: readonly LoadoutCard[]): AccountMeta[] {
  return cards.flatMap((card) => [
    { pubkey: cardPda(card.mint), isSigner: false, isWritable: false },
    { pubkey: card.tokenAccount, isSigner: false, isWritable: false },
  ]);
}

const bytes = (value: Uint8Array): number[] => Array.from(value);

// ---------------------------------------------------------------------------
// Instructions

export function initializeConfigIx(
  program: MarketClashProgram,
  admin: PublicKey,
  metadataBaseUri: string,
  validators: readonly PublicKey[],
): Promise<TransactionInstruction> {
  return program.methods
    .initializeConfig(metadataBaseUri, [...validators])
    .accountsStrict({
      admin,
      config: configPda(),
      systemProgram: SystemProgram.programId,
    })
    .instruction();
}

export function updateConfigIx(
  program: MarketClashProgram,
  admin: PublicKey,
  metadataBaseUri: string | null,
  validators: readonly PublicKey[] | null,
): Promise<TransactionInstruction> {
  return program.methods
    .updateConfig(metadataBaseUri, validators ? [...validators] : null)
    .accountsStrict({ admin, config: configPda() })
    .instruction();
}

export function createProfileIx(
  program: MarketClashProgram,
  authority: PublicKey,
): Promise<TransactionInstruction> {
  return program.methods
    .createProfile()
    .accountsStrict({
      authority,
      profile: profilePda(authority),
      systemProgram: SystemProgram.programId,
    })
    .instruction();
}

/** `mint` is a fresh keypair that must also sign the transaction. */
export function claimStarterCardIx(
  program: MarketClashProgram,
  authority: PublicKey,
  slot: number,
  mint: PublicKey,
): Promise<TransactionInstruction> {
  return program.methods
    .claimStarterCard(slot)
    .accountsStrict({
      authority,
      profile: profilePda(authority),
      config: configPda(),
      mintAuthority: mintAuthorityPda(),
      mint,
      tokenAccount: cardTokenAccount(authority, mint),
      card: cardPda(mint),
      tokenProgram: TOKEN_2022_PROGRAM_ID,
      associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
      systemProgram: SystemProgram.programId,
    })
    .instruction();
}

export interface CreateMatchParams {
  readonly creator: PublicKey;
  readonly nonce: bigint;
  readonly windowSecs: number;
  readonly stakeLamports: bigint;
  /** `PublicKey.default` for an open match. */
  readonly invited: PublicKey;
  readonly validator: PublicKey;
  readonly sessionKey: PublicKey;
  readonly loadout: readonly LoadoutCard[];
}

export function createMatchIx(
  program: MarketClashProgram,
  params: CreateMatchParams,
): Promise<TransactionInstruction> {
  const matchAccount = matchPda(params.creator, params.nonce);
  return program.methods
    .createMatch({
      nonce: new BN(params.nonce.toString()),
      windowSecs: params.windowSecs,
      stakeLamports: new BN(params.stakeLamports.toString()),
      invited: params.invited,
      validator: params.validator,
      sessionKey: params.sessionKey,
    })
    .accountsStrict({
      creator: params.creator,
      profile: profilePda(params.creator),
      config: configPda(),
      matchAccount,
      vault: vaultPda(matchAccount),
      systemProgram: SystemProgram.programId,
    })
    .remainingAccounts(loadoutMetas(params.loadout))
    .instruction();
}

export function cancelMatchIx(
  program: MarketClashProgram,
  creator: PublicKey,
  matchAccount: PublicKey,
): Promise<TransactionInstruction> {
  return program.methods
    .cancelMatch()
    .accountsStrict({
      creator,
      matchAccount,
      vault: vaultPda(matchAccount),
      systemProgram: SystemProgram.programId,
    })
    .instruction();
}

export interface JoinMatchParams {
  readonly opponent: PublicKey;
  readonly matchAccount: PublicKey;
  readonly matchId: bigint;
  readonly sessionKey: PublicKey;
  readonly loadout: readonly LoadoutCard[];
}

export function joinMatchIx(
  program: MarketClashProgram,
  params: JoinMatchParams,
): Promise<TransactionInstruction> {
  return program.methods
    .joinMatch(new BN(params.matchId.toString()), params.sessionKey)
    .accountsStrict({
      opponent: params.opponent,
      profile: profilePda(params.opponent),
      matchAccount: params.matchAccount,
      vault: vaultPda(params.matchAccount),
      systemProgram: SystemProgram.programId,
    })
    .remainingAccounts(loadoutMetas(params.loadout))
    .instruction();
}

/** Hands a Ready match to its ER validator; sent right after `join_match`. */
export function delegateMatchIx(
  program: MarketClashProgram,
  payer: PublicKey,
  creator: PublicKey,
  nonce: bigint,
): Promise<TransactionInstruction> {
  const matchAccount = matchPda(creator, nonce);
  return program.methods
    .delegateMatch(new BN(nonce.toString()))
    .accountsStrict({
      payer,
      bufferMatchAccount: delegateBufferPdaFromDelegatedAccountAndOwnerProgram(
        matchAccount,
        PROGRAM_ID,
      ),
      delegationRecordMatchAccount:
        delegationRecordPdaFromDelegatedAccount(matchAccount),
      delegationMetadataMatchAccount:
        delegationMetadataPdaFromDelegatedAccount(matchAccount),
      matchAccount,
      creator,
      ownerProgram: PROGRAM_ID,
      delegationProgram: DELEGATION_PROGRAM_ID,
      systemProgram: SystemProgram.programId,
    })
    .instruction();
}

/** ER: asks MagicBlock VRF for the match seed. Signed by a player's wallet or session key. */
export function requestSeedIx(
  program: MarketClashProgram,
  payer: PublicKey,
  matchAccount: PublicKey,
): Promise<TransactionInstruction> {
  return program.methods
    .requestSeed()
    .accountsStrict({
      payer,
      matchAccount,
      oracleQueue: EPHEMERAL_VRF_QUEUE,
      programIdentity: PROGRAM_IDENTITY,
      vrfProgram: VRF_PROGRAM_ID,
      slotHashes: SYSVAR_SLOT_HASHES_PUBKEY,
      systemProgram: SystemProgram.programId,
    })
    .instruction();
}

/** ER: commits `sha256(match ‖ round ‖ seat ‖ card ‖ direction ‖ salt)`. */
export function commitMoveIx(
  program: MarketClashProgram,
  signer: PublicKey,
  matchAccount: PublicKey,
  round: number,
  commitment: Uint8Array,
): Promise<TransactionInstruction> {
  return program.methods
    .commitMove(round, bytes(commitment))
    .accountsStrict({ signer, matchAccount })
    .remainingAccounts(feedMetas())
    .instruction();
}

export function revealMoveIx(
  program: MarketClashProgram,
  signer: PublicKey,
  matchAccount: PublicKey,
  move: { round: number; card: number; direction: number; salt: Uint8Array },
): Promise<TransactionInstruction> {
  return program.methods
    .revealMove(move.round, move.card, move.direction, bytes(move.salt))
    .accountsStrict({ signer, matchAccount })
    .remainingAccounts(feedMetas())
    .instruction();
}

/** Permissionless crank: deadlines, forfeits, window close, voids. */
export function advanceIx(
  program: MarketClashProgram,
  signer: PublicKey,
  matchAccount: PublicKey,
): Promise<TransactionInstruction> {
  return program.methods
    .advance()
    .accountsStrict({ signer, matchAccount })
    .remainingAccounts(feedMetas())
    .instruction();
}

export function rotateSessionKeyIx(
  program: MarketClashProgram,
  player: PublicKey,
  matchAccount: PublicKey,
  newKey: PublicKey,
): Promise<TransactionInstruction> {
  return program.methods
    .rotateSessionKey(newKey)
    .accountsStrict({ player, matchAccount })
    .instruction();
}

/** ER: commits the final state and returns the match to Solana. */
export function finishMatchIx(
  program: MarketClashProgram,
  payer: PublicKey,
  matchAccount: PublicKey,
): Promise<TransactionInstruction> {
  return program.methods
    .finishMatch()
    .accountsStrict({
      payer,
      matchAccount,
      magicProgram: MAGIC_PROGRAM_ID,
      magicContext: MAGIC_CONTEXT_ID,
    })
    .instruction();
}

export function settleMatchIx(
  program: MarketClashProgram,
  caller: PublicKey,
  matchAccount: PublicKey,
  players: readonly [PublicKey, PublicKey],
): Promise<TransactionInstruction> {
  const [playerOne, playerTwo] = players;
  return program.methods
    .settleMatch()
    .accountsStrict({
      caller,
      matchAccount,
      vault: vaultPda(matchAccount),
      playerOne,
      playerTwo,
      profileOne: profilePda(playerOne),
      profileTwo: profilePda(playerTwo),
      systemProgram: SystemProgram.programId,
    })
    .instruction();
}

/** `mint` is a fresh keypair that must also sign the transaction. */
export function claimRewardIx(
  program: MarketClashProgram,
  winner: PublicKey,
  matchAccount: PublicKey,
  mint: PublicKey,
): Promise<TransactionInstruction> {
  return program.methods
    .claimReward()
    .accountsStrict({
      winner,
      matchAccount,
      profile: profilePda(winner),
      config: configPda(),
      mintAuthority: mintAuthorityPda(),
      mint,
      tokenAccount: cardTokenAccount(winner, mint),
      card: cardPda(mint),
      tokenProgram: TOKEN_2022_PROGRAM_ID,
      associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
      systemProgram: SystemProgram.programId,
    })
    .instruction();
}

// ---------------------------------------------------------------------------
// Account views

export const MATCH_STATUSES = [
  "open",
  "ready",
  "awaitingSeed",
  "active",
  "finished",
  "voided",
] as const;
export type MatchStatus = (typeof MATCH_STATUSES)[number];

export const PHASES = ["commit", "window", "reveal", "done"] as const;
export type Phase = (typeof PHASES)[number];

function enumName<T extends readonly string[]>(
  value: unknown,
  names: T,
): T[number] {
  const key =
    value && typeof value === "object" ? Object.keys(value)[0] : undefined;
  const found = names.find((name) => name === key);
  if (!found) throw new Error(`Unexpected enum value ${JSON.stringify(value)}`);
  return found;
}

const big = (value: BN): bigint => BigInt(value.toString());
const num = (value: BN): number => value.toNumber();

export interface CardView {
  readonly address: PublicKey;
  readonly mint: PublicKey;
  readonly asset: number;
  readonly rarity: number;
  readonly serial: bigint;
  readonly origin: number;
  readonly mintedBy: PublicKey;
  readonly mintedAt: number;
}

export interface ProfileView {
  readonly address: PublicKey;
  readonly authority: PublicKey;
  readonly rating: number;
  readonly wins: number;
  readonly losses: number;
  readonly draws: number;
  readonly matchesPlayed: number;
  readonly cardsMinted: number;
  readonly starterClaimed: number;
  readonly totalPnlCents: number;
  readonly createdAt: number;
}

export interface ConfigView {
  readonly admin: PublicKey;
  readonly metadataBaseUri: string;
  readonly allowedValidators: PublicKey[];
  readonly cardsMinted: bigint;
  readonly matchesCreated: bigint;
}

export interface MoveView {
  readonly card: number;
  readonly direction: number;
  readonly state: number;
}

export interface MatchView {
  readonly address: PublicKey;
  readonly creator: PublicKey;
  readonly nonce: bigint;
  readonly matchId: bigint;
  readonly status: MatchStatus;
  readonly validator: PublicKey;
  readonly invited: PublicKey;
  readonly stakeLamports: bigint;
  readonly windowSecs: number;
  readonly createdAt: number;
  readonly players: [PublicKey, PublicKey];
  readonly sessionKeys: [PublicKey, PublicKey];
  readonly loadouts: { mint: PublicKey; asset: number; rarity: number }[][];
  readonly seed: Uint8Array;
  readonly vrfRequestedAt: number;
  readonly delegatedAt: number;
  readonly events: number[];
  readonly round: number;
  readonly phase: Phase;
  readonly phaseDeadline: number;
  readonly windowEnd: number;
  /** Each seat's commitment hash for the current round (zeros until committed). */
  readonly commitments: [Uint8Array, Uint8Array];
  readonly committed: [boolean, boolean];
  readonly moves: MoveView[][];
  readonly startPrices: bigint[][];
  readonly endPrices: bigint[][];
  readonly roundPnl: number[][];
  readonly totals: [number, number];
  readonly roundWins: [number, number];
  readonly cardsUsed: [number, number];
  readonly winner: number;
  readonly finishedAt: number;
  readonly settled: boolean;
  readonly rewardClaimed: boolean;
}

type Decoded = Record<string, unknown>;

function pair<T>(values: T[]): [T, T] {
  const [a, b] = values;
  if (a === undefined || b === undefined) throw new Error("Expected two seats");
  return [a, b];
}

/** Decodes a match and checks that it sits at its own PDA (throws otherwise). */
export function decodeMatch(
  program: MarketClashProgram,
  address: PublicKey,
  data: Buffer,
): MatchView {
  const m = program.coder.accounts.decode<Decoded>("match", data);
  const players = m.players as PublicKey[];
  const view: MatchView = {
    address,
    creator: m.creator as PublicKey,
    nonce: big(m.nonce as BN),
    matchId: big(m.matchId as BN),
    status: enumName(m.status, MATCH_STATUSES),
    validator: m.validator as PublicKey,
    invited: m.invited as PublicKey,
    stakeLamports: big(m.stakeLamports as BN),
    windowSecs: m.windowSecs as number,
    createdAt: num(m.createdAt as BN),
    players: pair(players),
    sessionKeys: pair(m.sessionKeys as PublicKey[]),
    loadouts: (
      m.loadouts as { mint: PublicKey; asset: number; rarity: number }[][]
    ).map((seat) =>
      seat.map((c) => ({ mint: c.mint, asset: c.asset, rarity: c.rarity })),
    ),
    seed: Uint8Array.from(m.seed as number[]),
    vrfRequestedAt: num(m.vrfRequestedAt as BN),
    delegatedAt: num(m.delegatedAt as BN),
    events: [...(m.events as number[])],
    round: m.round as number,
    phase: enumName(m.phase, PHASES),
    phaseDeadline: num(m.phaseDeadline as BN),
    windowEnd: num(m.windowEnd as BN),
    commitments: pair(
      (m.commitments as number[][]).map((c) => Uint8Array.from(c)),
    ),
    committed: pair(m.committed as boolean[]),
    moves: (m.moves as MoveView[][]).map((seat) =>
      seat.map((mv) => ({
        card: mv.card,
        direction: mv.direction,
        state: mv.state,
      })),
    ),
    startPrices: (m.startPrices as BN[][]).map((r) => r.map(big)),
    endPrices: (m.endPrices as BN[][]).map((r) => r.map(big)),
    roundPnl: (m.roundPnl as BN[][]).map((r) => r.map(num)),
    totals: pair((m.totals as BN[]).map(num)),
    roundWins: pair(m.roundWins as number[]),
    cardsUsed: pair(m.cardsUsed as number[]),
    winner: m.winner as number,
    finishedAt: num(m.finishedAt as BN),
    settled: m.settled as boolean,
    rewardClaimed: m.rewardClaimed as boolean,
  };
  // The data alone proves nothing: a delegated account's Solana copy is owned by the
  // delegation program whoever wrote it. Only a market_clash match sits at its PDA.
  if (!matchPda(view.creator, view.nonce).equals(address)) {
    throw new Error("Not a market_clash match account");
  }
  return view;
}

/** Mirrors `Match::reward_eligible`: decisive and both seats revealed a move. */
export function rewardEligible(
  match: Pick<MatchView, "status" | "winner" | "moves">,
): boolean {
  if (match.status !== "finished" || match.winner >= SEATS) return false;
  return (
    match.moves.length === SEATS &&
    match.moves.every((moves) =>
      moves.some((move) => move.state === MOVE_REVEALED),
    )
  );
}

export function decodeProfile(
  program: MarketClashProgram,
  address: PublicKey,
  data: Buffer,
): ProfileView {
  const p = program.coder.accounts.decode<Decoded>("profile", data);
  return {
    address,
    authority: p.authority as PublicKey,
    rating: p.rating as number,
    wins: p.wins as number,
    losses: p.losses as number,
    draws: p.draws as number,
    matchesPlayed: p.matchesPlayed as number,
    cardsMinted: p.cardsMinted as number,
    starterClaimed: p.starterClaimed as number,
    totalPnlCents: num(p.totalPnlCents as BN),
    createdAt: num(p.createdAt as BN),
  };
}

export function decodeCard(
  program: MarketClashProgram,
  address: PublicKey,
  data: Buffer,
): CardView {
  const c = program.coder.accounts.decode<Decoded>("card", data);
  return {
    address,
    mint: c.mint as PublicKey,
    asset: c.asset as number,
    rarity: c.rarity as number,
    serial: big(c.serial as BN),
    origin: c.origin as number,
    mintedBy: c.mintedBy as PublicKey,
    mintedAt: num(c.mintedAt as BN),
  };
}

export function decodeConfig(
  program: MarketClashProgram,
  data: Buffer,
): ConfigView {
  const c = program.coder.accounts.decode<Decoded>("config", data);
  return {
    admin: c.admin as PublicKey,
    metadataBaseUri: c.metadataBaseUri as string,
    allowedValidators: (c.allowedValidators as PublicKey[]).filter(
      (v) => !v.equals(PublicKey.default),
    ),
    cardsMinted: big(c.cardsMinted as BN),
    matchesCreated: big(c.matchesCreated as BN),
  };
}

// ---------------------------------------------------------------------------
// Fetchers (base layer unless noted)

export async function fetchConfig(
  program: MarketClashProgram,
  connection: Connection,
): Promise<ConfigView | null> {
  const info = await connection.getAccountInfo(configPda());
  return info && info.owner.equals(PROGRAM_ID)
    ? decodeConfig(program, info.data)
    : null;
}

export async function fetchProfile(
  program: MarketClashProgram,
  connection: Connection,
  owner: PublicKey,
): Promise<ProfileView | null> {
  const address = profilePda(owner);
  const info = await connection.getAccountInfo(address);
  return info && info.owner.equals(PROGRAM_ID)
    ? decodeProfile(program, address, info.data)
    : null;
}

/** A card the wallet holds, with the token account holding it. */
export type OwnedCard = CardView & { readonly tokenAccount: PublicKey };

/** The Card record for `mint`, or null when there is none (yet). */
export async function fetchCard(
  program: MarketClashProgram,
  connection: Connection,
  mint: PublicKey,
): Promise<CardView | null> {
  const address = cardPda(mint);
  const info = await connection.getAccountInfo(address);
  if (!info?.owner.equals(PROGRAM_ID)) return null;
  const card = decodeCard(program, address, info.data);
  return card.mint.equals(mint) ? card : null;
}

/** Cards a wallet holds: Token-2022 balances of 1 whose mint has a market_clash Card PDA. */
export async function fetchOwnedCards(
  program: MarketClashProgram,
  connection: Connection,
  owner: PublicKey,
): Promise<OwnedCard[]> {
  const tokens = await connection.getParsedTokenAccountsByOwner(owner, {
    programId: TOKEN_2022_PROGRAM_ID,
  });
  const held = tokens.value.flatMap(({ pubkey, account }) => {
    const parsed: unknown = account.data.parsed;
    const info = (
      parsed as { info?: { mint?: string; tokenAmount?: { amount?: string } } }
    )?.info;
    return info?.mint && info.tokenAmount?.amount === "1"
      ? [{ tokenAccount: pubkey, mint: new PublicKey(info.mint) }]
      : [];
  });
  if (held.length === 0) return [];
  const cards: (CardView & { tokenAccount: PublicKey })[] = [];
  for (let i = 0; i < held.length; i += 100) {
    const chunk = held.slice(i, i + 100);
    const infos = await connection.getMultipleAccountsInfo(
      chunk.map((h) => cardPda(h.mint)),
    );
    infos.forEach((info, j) => {
      const entry = chunk[j];
      if (!info || !entry || !info.owner.equals(PROGRAM_ID)) return;
      const card = decodeCard(program, cardPda(entry.mint), info.data);
      if (card.mint.equals(entry.mint))
        cards.push({ ...card, tokenAccount: entry.tokenAccount });
    });
  }
  return cards.sort((a, b) => b.rarity - a.rarity || a.asset - b.asset);
}

/** Byte offsets inside the Match account (after the 8-byte discriminator). */
export const MATCH_OFFSETS = {
  status: 8 + 32 + 8 + 8 + 1 + 1,
  invited: 8 + 32 + 8 + 8 + 1 + 1 + 1 + 32,
  playerOne: 8 + 32 + 8 + 8 + 1 + 1 + 1 + 32 + 32 + 8 + 2 + 8,
  playerTwo: 8 + 32 + 8 + 8 + 1 + 1 + 1 + 32 + 32 + 8 + 2 + 8 + 32,
} as const;

interface MemcmpFilter {
  memcmp: { offset: number; bytes: string };
}

function discriminatorFilter(
  program: MarketClashProgram,
  account: "match" | "profile",
): MemcmpFilter {
  const disc = program.coder.accounts.memcmp(account) as { bytes: string };
  return { memcmp: { offset: 0, bytes: disc.bytes } };
}

export interface MatchFilter {
  readonly status?: MatchStatus;
  readonly player?: PublicKey;
  readonly seat?: 0 | 1;
  /** Only matches reserved for this wallet. */
  readonly invited?: PublicKey;
}

function matchFilters(
  program: MarketClashProgram,
  filter: MatchFilter,
): MemcmpFilter[] {
  const filters: MemcmpFilter[] = [discriminatorFilter(program, "match")];
  if (filter.status) {
    const index = MATCH_STATUSES.indexOf(filter.status);
    filters.push({
      memcmp: { offset: MATCH_OFFSETS.status, bytes: base58Byte(index) },
    });
  }
  if (filter.player) {
    const offset =
      filter.seat === 1 ? MATCH_OFFSETS.playerTwo : MATCH_OFFSETS.playerOne;
    filters.push({ memcmp: { offset, bytes: filter.player.toBase58() } });
  }
  if (filter.invited) {
    filters.push({
      memcmp: {
        offset: MATCH_OFFSETS.invited,
        bytes: filter.invited.toBase58(),
      },
    });
  }
  return filters;
}

/** Matches owned by the program on Solana, optionally filtered by status, player or invitee. */
export async function fetchMatches(
  program: MarketClashProgram,
  connection: Connection,
  filter: MatchFilter = {},
): Promise<MatchView[]> {
  const filters = matchFilters(program, filter);
  const accounts = await connection.getProgramAccounts(PROGRAM_ID, { filters });
  return accounts
    .map(({ pubkey, account }) => decodeMatch(program, pubkey, account.data))
    .sort((a, b) => b.createdAt - a.createdAt);
}

/**
 * Calls `onMatch` whenever a program-owned match passing `filter` changes on Solana (a
 * websocket push, so a new invitation is seen without waiting for the next lobby scan).
 * Undecodable data is ignored: RPC data is untrusted. Returns the unsubscribe function.
 */
export function watchMatches(
  program: MarketClashProgram,
  connection: Connection,
  filter: MatchFilter,
  onMatch: (match: MatchView) => void,
): () => void {
  const id = connection.onProgramAccountChange(
    PROGRAM_ID,
    ({ accountId, accountInfo }) => {
      let view: MatchView;
      try {
        view = decodeMatch(program, accountId, accountInfo.data);
      } catch (err) {
        log.debug("Ignoring an undecodable pushed match", {
          address: accountId.toBase58(),
          err: serializeError(err),
        });
        return;
      }
      onMatch(view);
    },
    { commitment: "confirmed", filters: matchFilters(program, filter) },
  );
  return () => {
    void connection.removeProgramAccountChangeListener(id).catch(() => {});
  };
}

export async function fetchProfiles(
  program: MarketClashProgram,
  connection: Connection,
): Promise<ProfileView[]> {
  const accounts = await connection.getProgramAccounts(PROGRAM_ID, {
    filters: [discriminatorFilter(program, "profile")],
  });
  return accounts.map(({ pubkey, account }) =>
    decodeProfile(program, pubkey, account.data),
  );
}

const BASE58_DIGITS =
  "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

/** Base58 encoding of a single byte below 58 (enough for enum tags). */
function base58Byte(value: number): string {
  if (value === 0) return "1";
  const digit = BASE58_DIGITS[value];
  if (!digit) throw new RangeError("Enum tag out of range");
  return digit;
}

/**
 * Where a match lives now. A delegated match's Solana copy is owned by the delegation
 * program and is stale; the live state is on its validator's ER.
 */
export type MatchLocation = "base" | "delegated" | "missing";

export async function locateMatch(
  connection: Connection,
  matchAccount: PublicKey,
): Promise<{ location: MatchLocation; data: Buffer | null }> {
  const info = await connection.getAccountInfo(matchAccount);
  if (!info) return { location: "missing", data: null };
  if (info.owner.equals(DELEGATION_PROGRAM_ID))
    return { location: "delegated", data: info.data };
  if (info.owner.equals(PROGRAM_ID))
    return { location: "base", data: info.data };
  return { location: "missing", data: null };
}

/**
 * Several matches by address (e.g. the ones this browser holds session keys for), with
 * where each lives. A delegated match's Solana copy is its state at delegation time.
 */
export async function fetchMatchesByAddress(
  program: MarketClashProgram,
  connection: Connection,
  addresses: readonly PublicKey[],
): Promise<{ view: MatchView; location: "base" | "delegated" }[]> {
  const found: { view: MatchView; location: "base" | "delegated" }[] = [];
  for (let i = 0; i < addresses.length; i += 100) {
    const chunk = addresses.slice(i, i + 100);
    const infos = await connection.getMultipleAccountsInfo([...chunk]);
    infos.forEach((info, j) => {
      const address = chunk[j];
      if (!info || !address) return;
      const location = info.owner.equals(DELEGATION_PROGRAM_ID)
        ? "delegated"
        : info.owner.equals(PROGRAM_ID)
          ? "base"
          : null;
      if (!location) return;
      try {
        found.push({
          view: decodeMatch(program, address, info.data),
          location,
        });
      } catch (err) {
        // Not a match account (closed and reused, or another account type).
        log.debug("Skipped an undecodable match account", {
          address: address.toBase58(),
          err: serializeError(err),
        });
      }
    });
  }
  return found;
}
