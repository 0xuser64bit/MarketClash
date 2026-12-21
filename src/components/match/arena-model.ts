import { PublicKey } from "@solana/web3.js";
import {
  MOVE_FORFEITED,
  MOVE_PENDING,
  MOVE_REVEALED,
  type MatchView,
} from "@/chain/client";
import type {
  ArenaCard,
  ArenaSeat,
  ArenaSeries,
  ArenaState,
} from "@/game/arena-state";
import { RULES, asset, formatPnl, marketEvent, rarity } from "@/lib/rules";

const hex = (color: string) => Number.parseInt(color.replace("#", ""), 16);
const short = (key: PublicKey) =>
  `${key.toBase58().slice(0, 4)}…${key.toBase58().slice(-4)}`;

export interface SeatLabels {
  readonly names: readonly [string, string];
  readonly details: readonly [string, string];
}

export function defaultLabels(
  match: MatchView,
  houseBots?: readonly string[],
): SeatLabels {
  const name = (seat: 0 | 1) => {
    const key = match.players[seat];
    return houseBots?.includes(key.toBase58()) ? "House bot" : short(key);
  };
  return {
    names: [name(0), name(1)],
    details: ["Creator", "Challenger"],
  };
}

/** Bit `i` of `cardsUsed` marks loadout card `i` as played (set at reveal). */
export function playedMask(match: MatchView, seat: 0 | 1): Set<number> {
  const mask = match.cardsUsed[seat] ?? 0;
  const played = new Set<number>();
  for (let i = 0; i < RULES.loadoutSize; i += 1)
    if (mask & (1 << i)) played.add(i);
  return played;
}

function seatStatus(match: MatchView, seat: 0 | 1): string {
  if (match.status === "open")
    return seat === 0 ? "Waiting for a challenger" : "Seat open";
  if (match.status === "ready" || match.status === "awaitingSeed")
    return "Ready";
  if (match.status === "voided") return "Match voided";
  const round = Math.min(match.round, RULES.rounds - 1);
  const move = match.moves[seat]?.[round];
  if (match.status === "active" && match.phase !== "done") {
    if (move?.state === MOVE_FORFEITED) return describeMove(match, seat, round);
    if (move?.state === MOVE_REVEALED) return describeMove(match, seat, round);
    if (match.phase === "commit")
      return match.committed[seat] ? "Move locked" : "Choosing…";
    if (match.phase === "window")
      return match.committed[seat] ? "Position open" : "No move";
    return match.committed[seat] ? "Revealing…" : "No move";
  }
  const last = match.moves[seat]?.[RULES.rounds - 1];
  if (last?.state === MOVE_FORFEITED)
    return describeMove(match, seat, RULES.rounds - 1);
  return last?.state === MOVE_REVEALED
    ? describeMove(match, seat, RULES.rounds - 1)
    : "";
}

function lockedStatus(
  match: MatchView,
  seat: 0 | 1,
  move: { card: number; direction: number },
): string {
  const card = match.loadouts[seat]?.[move.card];
  const label = `${card ? asset(card.asset).symbol : "?"} ${move.direction === 0 ? "long" : "short"}`;
  if (match.phase === "window") return `${label} · position open`;
  if (match.phase === "reveal") return `${label} · revealing…`;
  return `${label} · locked`;
}

export function describeMove(
  match: MatchView,
  seat: 0 | 1,
  round: number,
): string {
  const move = match.moves[seat]?.[round];
  if (!move) return "";
  if (move.state === MOVE_FORFEITED) return `Round ${round + 1}: forfeited`;
  if (move.state !== MOVE_REVEALED) return "";
  const card = match.loadouts[seat]?.[move.card];
  const symbol = card ? asset(card.asset).symbol : "?";
  const side = move.direction === 0 ? "long" : "short";
  return `${symbol} ${side} ${formatPnl(match.roundPnl[seat]?.[round] ?? 0)}`;
}

function seatCards(match: MatchView, seat: 0 | 1): ArenaCard[] {
  // An empty seat has no hand yet: draw empty slots rather than the placeholder
  // cards the program stores there.
  if (match.players[seat].equals(PublicKey.default)) return [];
  const played = playedMask(match, seat);
  return (match.loadouts[seat] ?? [])
    .map((card) => {
      const a = asset(card.asset);
      const r = rarity(card.rarity);
      return {
        symbol: a.symbol,
        color: hex(a.color),
        ink: hex(a.ink),
        grade: card.rarity,
        rarity: r.name,
        rarityColor: hex(r.color),
        leverage: r.leverage,
        used: false,
      };
    })
    .map((card, i) => ({ ...card, used: played.has(i) }));
}

export interface PriceHistory {
  /** Per asset index: raw prices, oldest first. */
  readonly prices: readonly (readonly bigint[])[];
}

/** Basis points of `price` against `reference`, for the chart. */
export function changeBp(price: bigint, reference: bigint): number {
  if (reference <= 0n) return 0;
  return Number(((price - reference) * 1_000_000n) / reference) / 100;
}

/**
 * Chart series: during a price window each loadout asset is measured from the round's
 * snapshotted start price (what scoring uses); otherwise from the oldest point shown.
 */
export function chartSeries(
  match: MatchView,
  history: PriceHistory,
  highlightAsset: number | null,
): { label: string; series: ArenaSeries[] } {
  const assets = [
    ...new Set((match.loadouts.flat() ?? []).map((c) => c.asset)),
  ].sort((a, b) => a - b);
  const inWindow = match.status === "active" && match.phase === "window";
  const round = Math.min(match.round, RULES.rounds - 1);
  const series = assets.map((index): ArenaSeries => {
    const a = asset(index);
    const raw = history.prices[index] ?? [];
    const start = match.startPrices[round]?.[index] ?? 0n;
    const reference = inWindow && start > 0n ? start : (raw[0] ?? 0n);
    return {
      symbol: a.symbol,
      color: hex(a.color),
      points: raw.map((p) => changeBp(p, reference)),
      highlight: highlightAsset === index,
    };
  });
  return {
    label: inWindow
      ? `Round ${round + 1} price window: change since the start snapshot`
      : "Live oracle prices on the Ephemeral Rollup",
    series,
  };
}

const PHASE_LABEL: Record<string, string> = {
  commit: "Pick a card and a side",
  window: "Price window open",
  reveal: "Revealing moves",
  done: "Round complete",
};

export interface ArenaInput {
  readonly match: MatchView;
  /** The local player's seat, or null for a spectator. */
  readonly seat: 0 | 1 | null;
  /** Chain time minus local time, in seconds. */
  readonly clockOffset: number;
  readonly selectedCard: number | null;
  /** The local player's committed move for the current round, from this browser. */
  readonly localMove?: {
    readonly card: number;
    readonly direction: number;
  } | null;
  readonly history: PriceHistory;
  readonly labels: SeatLabels;
}

/** Builds what the arena draws. Opponent on top, the local player (or seat 0) below. */
export function toArenaState({
  match,
  seat,
  clockOffset,
  selectedCard,
  localMove = null,
  history,
  labels,
}: ArenaInput): ArenaState {
  const me: 0 | 1 = seat ?? 0;
  const them: 0 | 1 = me === 0 ? 1 : 0;
  const round = Math.min(match.round, RULES.rounds - 1);
  const active = match.status === "active";
  const event =
    active || match.status === "finished" ? match.events[round] : undefined;
  const canSelect =
    seat !== null &&
    active &&
    match.phase === "commit" &&
    !match.committed[seat];
  // After committing, keep showing the card this browser locked in until it reveals.
  const pending = match.moves[me]?.[round]?.state === MOVE_PENDING;
  const locked =
    seat !== null && active && match.committed[seat] && pending && localMove
      ? localMove
      : null;
  const shownCard = canSelect ? selectedCard : (locked?.card ?? null);

  let deadline: number | null = null;
  let phaseSecs = 0;
  if (active && match.phase === "window") {
    deadline = match.windowEnd;
    phaseSecs = match.windowSecs;
  } else if (active && (match.phase === "commit" || match.phase === "reveal")) {
    deadline = match.phaseDeadline;
    phaseSecs = match.phase === "commit" ? RULES.commitSecs : RULES.revealSecs;
  }

  const seatView = (s: 0 | 1): ArenaSeat => ({
    label: labels.names[s],
    detail: labels.details[s],
    totalCents: match.totals[s],
    roundWins: match.roundWins[s],
    status:
      s === me && locked
        ? lockedStatus(match, me, locked)
        : seatStatus(match, s),
    cards: seatCards(match, s),
    isYou: seat === s,
  });

  const mineCard =
    shownCard !== null ? match.loadouts[me]?.[shownCard] : undefined;
  const revealed = match.moves[me]?.[round];
  const highlight =
    mineCard?.asset ??
    (revealed?.state === MOVE_REVEALED
      ? match.loadouts[me]?.[revealed.card]?.asset
      : undefined) ??
    null;
  const chart = chartSeries(match, history, highlight);

  const completed =
    match.status === "finished" ? RULES.rounds : active ? match.round : 0;
  const results = Array.from({ length: completed }, (_, r) => ({
    round: r,
    // Display order, like `seats`: opponent first, then the local player.
    pnlCents: [
      match.roundPnl[them]?.[r] ?? 0,
      match.roundPnl[me]?.[r] ?? 0,
    ] as const,
  }));

  let banner: ArenaState["banner"] = null;
  if (match.status === "finished") {
    if (match.winner === 2) {
      banner = {
        title: "Draw",
        subtitle: "Stakes are returned at settlement.",
      };
    } else {
      // A spectator reads the margin from the winner's side, not seat 0's.
      const perspective: 0 | 1 = seat ?? (match.winner === 1 ? 1 : 0);
      const other: 0 | 1 = perspective === 0 ? 1 : 0;
      const diff = formatPnl(match.totals[perspective] - match.totals[other]);
      if (seat === null)
        banner = {
          title: `${labels.names[perspective]} wins`,
          subtitle: `Margin ${diff}`,
        };
      else if (match.winner === seat)
        banner = { title: "You win", subtitle: `Margin ${diff}` };
      else banner = { title: "You lose", subtitle: `Margin ${diff}` };
    }
  } else if (match.status === "voided") {
    banner = {
      title: "Match voided",
      subtitle: "Stakes are refunded at settlement.",
    };
  } else if (match.status === "open") {
    banner = {
      title: "Waiting for a challenger",
      subtitle: "Share this page's link to invite someone.",
    };
  } else if (match.status === "ready" || match.status === "awaitingSeed") {
    banner = {
      title: "Rolling market events",
      subtitle:
        "MagicBlock VRF is drawing this match's events on the Ephemeral Rollup.",
    };
  }

  const eventInfo = event === undefined ? null : marketEvent(event);
  return {
    title:
      match.status === "finished"
        ? "Match complete"
        : `Round ${round + 1} of ${RULES.rounds}`,
    phase: active ? (PHASE_LABEL[match.phase] ?? "") : "",
    round: completed,
    rounds: RULES.rounds,
    event: eventInfo
      ? { name: eventInfo.name, effect: eventInfo.effect }
      : null,
    deadlineMs: deadline === null ? null : (deadline - clockOffset) * 1000,
    phaseSecs,
    seats: [seatView(them), seatView(me)],
    chartLabel: chart.label,
    series: chart.series,
    results,
    selectedCard: shownCard,
    lockedMove: locked
      ? { index: locked.card, direction: locked.direction }
      : null,
    canSelect,
    banner,
  };
}
