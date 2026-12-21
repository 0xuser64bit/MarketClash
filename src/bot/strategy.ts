/**
 * How the house bot chooses matches and moves. Pure, so it is unit-tested; the service
 * (src/bot/house-bot.ts) supplies prices, time and randomness. Math.random is fine here:
 * it shapes the bot's behaviour, never an outcome (VRF and the program decide those).
 * It follows short-term momentum with the card that has the most leverage on the strongest mover, and
 * sometimes fades the move instead, so it is beatable and not predictable.
 */

import { PublicKey } from "@solana/web3.js";
import { type MatchView, rewardEligible } from "@/chain/client";
import { canJoin } from "@/chain/lobby";
import {
  DIRECTION_LONG,
  DIRECTION_SHORT,
  type Direction,
  rarity,
} from "@/lib/rules";

export interface BotCard {
  readonly asset: number;
  readonly rarity: number;
}

export interface MoveChoice {
  readonly card: number;
  readonly direction: Direction;
}

/** Chance of fading the momentum instead of following it. */
export const CONTRARIAN_CHANCE = 0.25;

export function chooseMove(
  loadout: readonly BotCard[],
  used: ReadonlySet<number>,
  /** Recent price change per asset in basis points, or null when unknown. */
  momentumBp: (asset: number) => number | null,
  random: () => number,
): MoveChoice {
  const candidates = loadout
    .map((card, index) => ({ card, index }))
    .filter(({ index }) => !used.has(index));
  if (candidates.length === 0) throw new Error("No unplayed card left");

  let best = candidates[0] as (typeof candidates)[number];
  let bestScore = Number.NEGATIVE_INFINITY;
  for (const candidate of candidates) {
    const move = Math.abs(momentumBp(candidate.card.asset) ?? 0);
    const leverage = rarity(candidate.card.rarity).leverage;
    // Leverage breaks ties (and decides when no prices are known yet).
    const score = move * leverage + leverage / 1_000;
    if (score > bestScore) {
      best = candidate;
      bestScore = score;
    }
  }

  const momentum = momentumBp(best.card.asset);
  let direction: Direction =
    momentum === null || momentum === 0
      ? random() < 0.5
        ? DIRECTION_LONG
        : DIRECTION_SHORT
      : momentum > 0
        ? DIRECTION_LONG
        : DIRECTION_SHORT;
  if (momentum !== null && momentum !== 0 && random() < CONTRARIAN_CHANCE) {
    direction = direction === DIRECTION_LONG ? DIRECTION_SHORT : DIRECTION_LONG;
  }
  return { card: best.index, direction };
}

/**
 * Seconds the bot pauses before committing in a round, so it does not always move
 * first. Short: the round cannot close until both seats commit.
 */
export function thinkSecs(random: () => number): number {
  return 1 + random() * 2;
}

/**
 * Whether the bot should commit now. Once the opponent has locked in they are waiting
 * on the bot, so it commits almost at once; it never waits into the last five seconds.
 */
export function commitDue({
  now,
  opened,
  deadline,
  think,
  opponentCommitted,
}: {
  now: number;
  opened: number;
  deadline: number;
  think: number;
  opponentCommitted: boolean;
}): boolean {
  if (now >= deadline - 5) return true;
  return now >= opened + (opponentCommitted ? Math.min(think, 0.5) : think);
}

/** Seconds the bot leaves a won-by-the-opponent match unsettled for their own claim. */
export const WINNER_SETTLE_GRACE_SECS = 60;

/**
 * Whether the bot should settle a returned match now. When the opponent won a reward
 * they settle and claim in one transaction, so settling first would make theirs fail:
 * the bot waits a minute before settling for them.
 */
export function shouldSettle(
  match: Pick<MatchView, "status" | "winner" | "moves" | "finishedAt">,
  botSeat: number,
  nowSecs: number,
): boolean {
  const opponentRewarded =
    match.status === "finished" &&
    match.winner < 2 &&
    match.winner !== botSeat &&
    rewardEligible(match);
  return (
    !opponentRewarded || nowSecs - match.finishedAt >= WINNER_SETTLE_GRACE_SECS
  );
}

/** Picks a three-card loadout: highest rarity first, then as many distinct assets as possible. */
export function chooseLoadout<T extends BotCard>(
  cards: readonly T[],
  size = 3,
): T[] {
  const sorted = [...cards].sort((a, b) => b.rarity - a.rarity);
  const picked: T[] = [];
  for (const card of sorted) {
    if (picked.length === size) break;
    if (!picked.some((p) => p.asset === card.asset)) picked.push(card);
  }
  for (const card of sorted) {
    if (picked.length === size) break;
    if (!picked.includes(card)) picked.push(card);
  }
  return picked;
}

/**
 * Whether the bot takes a match: free matches only, either inviting the bot or left
 * untaken in the open lobby for `openAfterSecs` (0 turns open matches off).
 */
export function mayJoin(
  match: MatchView,
  bot: PublicKey,
  nowSecs: number,
  openAfterSecs: number,
): boolean {
  if (!canJoin(match, bot) || match.stakeLamports !== 0n) return false;
  if (match.invited.equals(bot)) return true;
  return (
    openAfterSecs > 0 &&
    match.invited.equals(PublicKey.default) &&
    nowSecs - match.createdAt >= openAfterSecs
  );
}

/**
 * The open matches the bot should join, in the order it should try them: direct
 * invitations first so a player waiting in a house match is never queued behind the
 * open lobby, then the oldest open seats first.
 */
export function joinCandidates(
  matches: readonly MatchView[],
  bot: PublicKey,
  nowSecs: number,
  openAfterSecs: number,
): MatchView[] {
  return matches
    .filter((match) => mayJoin(match, bot, nowSecs, openAfterSecs))
    .sort((a, b) => {
      const invitedA = a.invited.equals(bot) ? 0 : 1;
      const invitedB = b.invited.equals(bot) ? 0 : 1;
      return invitedA - invitedB || a.createdAt - b.createdAt;
    });
}

export interface JoinGate {
  readonly match: MatchView;
  readonly bot: PublicKey;
  readonly nowSecs: number;
  readonly openAfterSecs: number;
  readonly maxActive: number;
  readonly activeCount: number;
  readonly alreadySeated: boolean;
  /** The bot already has another unfinished match with this creator. */
  readonly creatorBusy: boolean;
}

/**
 * Whether the bot should try to take a seat now. A direct invitation is never held
 * back because the bot is already playing this creator's other match; only untaken
 * open seats are bounded one per creator, and everything shares the global cap.
 */
export function shouldAttemptJoin({
  match,
  bot,
  nowSecs,
  openAfterSecs,
  maxActive,
  activeCount,
  alreadySeated,
  creatorBusy,
}: JoinGate): boolean {
  if (alreadySeated || activeCount >= maxActive) return false;
  if (!mayJoin(match, bot, nowSecs, openAfterSecs)) return false;
  return match.invited.equals(bot) || !creatorBusy;
}

interface Sample {
  readonly at: number;
  readonly price: bigint;
}

/** A short price history per asset, to read recent momentum from. */
export class PriceTracker {
  private readonly series = new Map<number, Sample[]>();

  constructor(
    private readonly keepMs = 60_000,
    private readonly lookbackMs = 20_000,
  ) {}

  record(asset: number, price: bigint, at: number): void {
    const kept = (this.series.get(asset) ?? []).filter(
      (s) => at - s.at <= this.keepMs,
    );
    kept.push({ at, price });
    this.series.set(asset, kept);
  }

  /** Change over the lookback window in basis points, or null without two samples. */
  momentumBp(asset: number): number | null {
    const series = this.series.get(asset);
    const last = series?.[series.length - 1];
    if (!series || !last || series.length < 2) return null;
    const reference = series.find((s) => last.at - s.at <= this.lookbackMs);
    if (!reference || reference === last || reference.price <= 0n) return null;
    return (
      Number(((last.price - reference.price) * 1_000_000n) / reference.price) /
      100
    );
  }
}
