/**
 * The plain data the arena renders. The app maps onchain match state into this shape;
 * the runtime never sees chain types, keys or connections (ADR 0004).
 */

export interface ArenaCard {
  readonly symbol: string;
  /** Asset accent colour, `0xRRGGBB`: the chart line and legend. */
  readonly color: number;
  /** The asset's printing ink, `0xRRGGBB`: the card's cartouche and rules. */
  readonly ink: number;
  /** Printing grade, 0 (Common) to 3 (Legendary): the card's frame. */
  readonly grade: number;
  readonly rarity: string;
  readonly rarityColor: number;
  readonly leverage: number;
  /** Already played in an earlier round. */
  readonly used: boolean;
  /** Face-down: an opponent card whose round has not been revealed yet. */
  readonly hidden?: boolean;
}

export interface ArenaSeat {
  readonly label: string;
  readonly detail: string;
  /** Cumulative PnL in cents. */
  readonly totalCents: number;
  readonly roundWins: number;
  /** Short status line, e.g. "Move locked" or "SOL long +$31.00". */
  readonly status: string;
  readonly cards: readonly ArenaCard[];
  readonly isYou: boolean;
}

export interface ArenaSeries {
  readonly symbol: string;
  readonly color: number;
  /** Change since the reference price, in basis points, oldest first. */
  readonly points: readonly number[];
  readonly highlight: boolean;
}

export interface ArenaRoundResult {
  readonly round: number;
  /** In seat display order: top (opponent) first, then the local player. */
  readonly pnlCents: readonly [number, number];
}

export interface ArenaState {
  readonly title: string;
  readonly phase: string;
  readonly round: number;
  readonly rounds: number;
  readonly event: { readonly name: string; readonly effect: string } | null;
  /**
   * Local epoch ms when the current phase ends (chain deadline corrected by the measured
   * clock offset), or null when no timer runs. Display only: the program enforces every
   * deadline, and nothing in the UI is gated on this countdown.
   */
  readonly deadlineMs: number | null;
  readonly phaseSecs: number;
  /** Top seat first (the opponent), then the local player. */
  readonly seats: readonly [ArenaSeat, ArenaSeat];
  readonly chartLabel: string;
  readonly series: readonly ArenaSeries[];
  readonly results: readonly ArenaRoundResult[];
  /** The card the local player has picked for this round, if any. */
  readonly selectedCard: number | null;
  /**
   * The move the local player locked in this round, while it is still sealed:
   * the arena stamps that card LONG or SHORT (direction 0 or 1) with a flip.
   */
  readonly lockedMove: {
    readonly index: number;
    readonly direction: number;
  } | null;
  /** Whether the local player may pick a card now. */
  readonly canSelect: boolean;
  readonly banner: { readonly title: string; readonly subtitle: string } | null;
}

/** Input the arena reports back to the host. */
export type ArenaIntent = {
  readonly type: "select-card";
  readonly index: number;
};

export const ARENA_STATE_KEY = "arena";
