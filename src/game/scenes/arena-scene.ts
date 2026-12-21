import Phaser from "phaser";
import { formatPnl } from "@/lib/rules";
import {
  ARENA_STATE_KEY,
  type ArenaCard,
  type ArenaIntent,
  type ArenaSeat,
  type ArenaState,
} from "@/game/arena-state";

export const ARENA_SCENE_KEY = "Arena";

const W = 1024;
const MARGIN = 32;

/**
 * The site's design tokens (src/app/globals.css), for a canvas that cannot read CSS. The
 * arena is a sunken well on the desk: hairlines, ink in three strengths, and colour only
 * for money, asset inks and the Legendary grade.
 */
export const DESK = {
  sunken: 0xf3f1ec,
  raised: 0xfbfaf8,
  line: 0xe7e3db,
  lineStrong: 0xc9c3b7,
  ink: 0x181613,
  ink2: 0x4d4840,
  gain: 0x147a4a,
  loss: 0xc0392b,
  gold: 0x8f6210,
  /** Card paper, as printed by src/lib/card-art.ts. */
  paper: 0xf1eadb,
  paperEdge: 0xd6cbb3,
  paperInk: 0x1b1915,
  foil: 0xa9802a,
} as const;

const TEXT = {
  ink: "#181613",
  ink2: "#4d4840",
  ink3: "#6f695f",
  gain: "#147a4a",
  loss: "#c0392b",
  gold: "#8f6210",
  paper: "#f1eadb",
  paperInk: "#1b1915",
  paperMuted: "#6d665a",
} as const;

const SERIF =
  '"Iowan Old Style", "Palatino Linotype", Palatino, "URW Palladio L", P052, "Book Antiqua", Georgia, serif';
const SANS =
  'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", sans-serif';
const MONO =
  'ui-monospace, "SF Mono", SFMono-Regular, "Cascadia Mono", Menlo, Consolas, monospace';

type Voice = "serif" | "sans" | "mono";
const FAMILY: Record<Voice, string> = { serif: SERIF, sans: SANS, mono: MONO };

/** Header, seats and chart, top to bottom. */
const HEADER_RULE = 104;
const TOP_SEAT = 124;
const CHART = { x: MARGIN, y: 276, w: W - MARGIN * 2, h: 252 };
const BOTTOM_SEAT = 552;
/** Card rows are centred in the space right of the seat column. */
const ROW_CENTER = 656;

const RESOLUTION =
  typeof window === "undefined" ? 1 : Math.min(2, window.devicePixelRatio || 1);

function text(
  scene: Phaser.Scene,
  x: number,
  y: number,
  size: number,
  voice: Voice = "sans",
  color: string = TEXT.ink,
  style = "normal",
): Phaser.GameObjects.Text {
  return scene.add
    .text(x, y, "", {
      fontFamily: FAMILY[voice],
      fontSize: `${size}px`,
      color,
      fontStyle: style,
    })
    .setResolution(RESOLUTION);
}

function setText(target: Phaser.GameObjects.Text, value: string): void {
  if (target.text !== value) target.setText(value);
}

export const pnlColor = (cents: number) =>
  cents > 0 ? TEXT.gain : cents < 0 ? TEXT.loss : TEXT.ink2;

/** Fraction of the phase left, 0 to 1, for the countdown rule. */
export function countdownFraction(
  deadlineMs: number,
  phaseSecs: number,
  now: number,
): number {
  if (phaseSecs <= 0) return 0;
  return Math.min(1, Math.max(0, deadlineMs - now) / (phaseSecs * 1000));
}

/**
 * One card slot: the card printed small, as a certificate on paper (the same layout as
 * the full card art), or its back when face-down. Optionally clickable.
 */
class CardSlot {
  readonly container: Phaser.GameObjects.Container;
  private readonly frame: Phaser.GameObjects.Graphics;
  private readonly symbol: Phaser.GameObjects.Text;
  private readonly leverage: Phaser.GameObjects.Text;
  private readonly grade: Phaser.GameObjects.Text;
  private readonly stamp: Phaser.GameObjects.Text;
  private readonly baseY: number;
  private lifted = false;
  /** The side this card is stamped with (0 long, 1 short), or null. */
  private stamped: number | null = null;
  private readonly hit: Phaser.GameObjects.Rectangle | null = null;
  /** Whether a click picks this card: set by render from the state. */
  private pickable = false;

  constructor(
    private readonly scene: Phaser.Scene,
    x: number,
    y: number,
    private readonly w: number,
    private readonly h: number,
    onSelect?: () => void,
  ) {
    this.baseY = y;
    this.frame = scene.add.graphics();
    this.symbol = text(
      scene,
      w / 2,
      h * 0.4,
      Math.round(h * 0.15),
      "serif",
      TEXT.paper,
      "bold",
    ).setOrigin(0.5);
    // The bid stamp takes the cartouche when the move is locked.
    this.stamp = text(
      scene,
      w / 2,
      h * 0.4,
      Math.round(h * 0.14),
      "serif",
      TEXT.paper,
      "bold",
    )
      .setOrigin(0.5)
      .setVisible(false);
    this.leverage = text(
      scene,
      w / 2,
      h * 0.7,
      Math.round(h * 0.12),
      "mono",
      TEXT.paperInk,
    ).setOrigin(0.5);
    this.grade = text(
      scene,
      w / 2,
      h * 0.86,
      Math.max(12, Math.round(h * 0.075)),
      "sans",
      TEXT.paperMuted,
    ).setOrigin(0.5);
    const children: Phaser.GameObjects.GameObject[] = [
      this.frame,
      this.symbol,
      this.stamp,
      this.leverage,
      this.grade,
    ];
    if (onSelect) {
      const hit = scene.add.rectangle(w / 2, h / 2, w, h, 0xffffff, 0.001);
      hit.setInteractive();
      hit.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, () => {
        if (this.pickable) onSelect();
      });
      // A pickable card swells towards the pointer, like a card you can pick up.
      hit.on(Phaser.Input.Events.GAMEOBJECT_POINTER_OVER, () => {
        if (!this.pickable || this.stamped !== null) return;
        this.scene.tweens.killTweensOf(this.container);
        this.scene.tweens.add({
          targets: this.container,
          scaleX: 1.05,
          scaleY: 1.05,
          duration: 140,
          ease: "Sine.easeOut",
        });
      });
      hit.on(Phaser.Input.Events.GAMEOBJECT_POINTER_OUT, () => {
        if (this.stamped !== null) return;
        this.scene.tweens.killTweensOf(this.container);
        this.scene.tweens.add({
          targets: this.container,
          scaleX: 1,
          scaleY: 1,
          duration: 160,
          ease: "Sine.easeOut",
        });
      });
      children.push(hit);
      this.hit = hit;
    }
    this.container = scene.add.container(x, y, children);
  }

  render(
    card: ArenaCard | undefined,
    selected: boolean,
    selectable: boolean,
    bid: number | null = null,
  ): void {
    // A fresh lock-in slams the card edge-on and it pops back stamped; a new round
    // (or no move yet) quietly lifts the stamp.
    if (bid !== this.stamped) {
      this.stamped = bid;
      this.scene.tweens.killTweensOf(this.container);
      this.container.setScale(1);
      if (bid !== null) this.flip();
    }

    const g = this.frame;
    const { w, h } = this;
    const r = Math.round(w * 0.08);
    const stamped = this.stamped !== null;
    this.pickable = Boolean(card && selectable && !card.used && !card.hidden);
    if (this.hit?.input)
      this.hit.input.cursor = this.pickable ? "pointer" : false;
    g.clear();
    this.stamp.setVisible(false);
    this.symbol.setVisible(true);
    this.container.setAlpha(card?.used && !selected ? 0.45 : 1);
    if (!card) {
      g.lineStyle(1, DESK.line, 1);
      g.strokeRoundedRect(0, 0, w, h, r);
      this.write("", "", "");
      return;
    }
    if (card.hidden) {
      this.drawBack(r);
      this.write("", "", "");
      return;
    }

    // A locked bid inks the cartouche in the side's colour: gain for long, loss
    // for short.
    const bidInk =
      this.stamped === 0
        ? DESK.gain
        : this.stamped === 1
          ? DESK.loss
          : card.ink;

    // Paper, its edge, and the printed frame: one rule for Common, a second for Rare, a
    // heavier frame for Epic and foil for Legendary, as on the full card.
    g.fillStyle(DESK.paper, 1);
    g.fillRoundedRect(0, 0, w, h, r);
    g.lineStyle(1, DESK.paperEdge, 1);
    g.strokeRoundedRect(0, 0, w, h, r);
    const inset = Math.max(4, Math.round(w * 0.06));
    const frame =
      card.grade >= 3
        ? { width: 2, color: DESK.foil }
        : { width: card.grade === 2 ? 2 : 1, color: card.ink };
    g.lineStyle(frame.width, frame.color, card.grade >= 3 ? 1 : 0.7);
    g.strokeRoundedRect(inset, inset, w - inset * 2, h - inset * 2, r / 2);
    if (card.grade >= 1) {
      g.lineStyle(1, frame.color, 0.45);
      g.strokeRoundedRect(
        inset + 3,
        inset + 3,
        w - (inset + 3) * 2,
        h - (inset + 3) * 2,
        r / 3,
      );
    }

    // The engraved rosette behind the cartouche, then the cartouche in the asset's ink.
    const cx = w / 2;
    const cy = h * 0.4;
    g.lineStyle(1, card.ink, 0.28);
    for (let i = 0; i < 3; i += 1)
      g.strokeEllipse(cx, cy, w * (0.62 + i * 0.1), h * (0.34 + i * 0.05));
    g.fillStyle(bidInk, 1);
    g.fillEllipse(cx, cy, w * 0.68, h * 0.26);
    g.lineStyle(1, DESK.paper, 0.6);
    g.strokeEllipse(cx, cy, w * 0.6, h * 0.21);

    // A rule above the ledger line, as on the full card.
    g.lineStyle(1, DESK.paperInk, 0.25);
    g.lineBetween(inset + 6, h * 0.6, w - inset - 6, h * 0.6);

    this.write(
      card.symbol,
      `${card.leverage}×`,
      (card.used ? "Played" : card.rarity).toUpperCase(),
    );
    if (stamped) {
      this.symbol.setVisible(false);
      this.stamp.setText(this.stamped === 0 ? "LONG" : "SHORT");
      this.stamp.setVisible(true);
      g.lineStyle(2.5, bidInk, 0.9);
      g.strokeRoundedRect(-4, -4, w + 8, h + 8, r + 4);
    }

    if (selected) {
      g.lineStyle(3, DESK.ink, 1);
      g.strokeRoundedRect(-7, -7, w + 14, h + 14, r + 5);
    } else if (selectable && !card.used) {
      g.lineStyle(1, DESK.lineStrong, 1);
      g.strokeRoundedRect(-6, -6, w + 12, h + 12, r + 4);
    }

    if (selected !== this.lifted) {
      this.lifted = selected;
      this.scene.tweens.add({
        targets: this.container,
        y: selected ? this.baseY - 12 : this.baseY,
        duration: 160,
        ease: "Sine.easeOut",
      });
    }
  }

  /** The lock-in flourish: edge-on like a card spinning on the desk, back with a bounce. */
  private flip(): void {
    this.scene.tweens.chain({
      targets: this.container,
      tweens: [
        { scaleX: 0, scaleY: 1.08, duration: 140, ease: "Sine.easeIn" },
        { scaleX: 1, scaleY: 1, duration: 300, ease: "Back.easeOut" },
      ],
    });
  }

  /** The card's back: dark stock with a foil frame and a lattice, nothing to read. */
  private drawBack(r: number): void {
    const g = this.frame;
    const { w, h } = this;
    g.fillStyle(DESK.paperInk, 1);
    g.fillRoundedRect(0, 0, w, h, r);
    g.lineStyle(1, DESK.foil, 0.8);
    g.strokeRoundedRect(5, 5, w - 10, h - 10, r / 2);
    g.lineStyle(1, DESK.foil, 0.18);
    const step = Math.max(8, Math.round(w / 9));
    for (let yy = 9 + step; yy < h - 9; yy += step)
      g.lineBetween(9, yy, w - 9, yy);
    for (let xx = 9 + step; xx < w - 9; xx += step)
      g.lineBetween(xx, 9, xx, h - 9);
    g.lineStyle(1, DESK.foil, 0.6);
    g.strokeEllipse(w / 2, h / 2, w * 0.42, h * 0.2);
  }

  private write(symbol: string, leverage: string, grade: string): void {
    // Four-letter symbols (BONK) set smaller to stay inside the cartouche, as on the card.
    const size = Math.round(this.h * (symbol.length >= 4 ? 0.115 : 0.15));
    if (this.symbol.style.fontSize !== `${size}px`)
      this.symbol.setFontSize(size);
    setText(this.symbol, symbol);
    setText(this.leverage, leverage);
    setText(this.grade, grade);
  }
}

interface SeatView {
  label: Phaser.GameObjects.Text;
  detail: Phaser.GameObjects.Text;
  total: Phaser.GameObjects.Text;
  status: Phaser.GameObjects.Text;
  wins: Phaser.GameObjects.Graphics;
  cards: CardSlot[];
  totalAnchor: { x: number; y: number };
}

/**
 * The match arena: both seats, their cards, the live price chart, the phase countdown
 * and the market event. Everything is drawn from the `ArenaState` in the game registry.
 */
export class ArenaScene extends Phaser.Scene {
  private state: ArenaState | undefined;
  private seats: SeatView[] = [];
  private title!: Phaser.GameObjects.Text;
  private phase!: Phaser.GameObjects.Text;
  private rounds!: Phaser.GameObjects.Graphics;
  private eventLabel!: Phaser.GameObjects.Text;
  private eventName!: Phaser.GameObjects.Text;
  private eventEffect!: Phaser.GameObjects.Text;
  private countdown!: Phaser.GameObjects.Graphics;
  private countdownText!: Phaser.GameObjects.Text;
  private chart!: Phaser.GameObjects.Graphics;
  private chartLabel!: Phaser.GameObjects.Text;
  private legend: Phaser.GameObjects.Text[] = [];
  private banner!: Phaser.GameObjects.Container;
  private bannerRule!: Phaser.GameObjects.Graphics;
  private bannerTitle!: Phaser.GameObjects.Text;
  private bannerSubtitle!: Phaser.GameObjects.Text;
  private shownResults = 0;
  private hasRendered = false;

  constructor(
    private readonly onIntent: (intent: ArenaIntent) => void = () => {},
  ) {
    super(ARENA_SCENE_KEY);
  }

  create(): void {
    const rules = this.add.graphics();
    rules.lineStyle(1, DESK.line, 1);
    rules.lineBetween(MARGIN, HEADER_RULE, W - MARGIN, HEADER_RULE);
    rules.lineBetween(CHART.x, CHART.y, CHART.x + CHART.w, CHART.y);
    rules.lineBetween(
      CHART.x,
      CHART.y + CHART.h,
      CHART.x + CHART.w,
      CHART.y + CHART.h,
    );

    this.title = text(this, MARGIN, 24, 32, "serif");
    this.phase = text(this, MARGIN, 66, 18, "sans", TEXT.ink2);
    this.rounds = this.add.graphics();

    this.eventLabel = text(this, W / 2, 22, 13, "sans", TEXT.gold).setOrigin(
      0.5,
      0,
    );
    this.eventName = text(this, W / 2, 40, 24, "serif").setOrigin(0.5, 0);
    this.eventEffect = text(this, W / 2, 72, 16, "sans", TEXT.ink2).setOrigin(
      0.5,
      0,
    );

    this.countdown = this.add.graphics();
    this.countdownText = text(
      this,
      W - MARGIN,
      28,
      36,
      "mono",
      TEXT.ink,
    ).setOrigin(1, 0);

    this.chart = this.add.graphics();
    this.chartLabel = text(this, CHART.x, CHART.y + 12, 14, "sans", TEXT.ink3);
    for (let i = 0; i < 6; i += 1) {
      this.legend.push(
        text(
          this,
          CHART.x + CHART.w,
          CHART.y + 12 + i * 22,
          16,
          "mono",
        ).setOrigin(1, 0),
      );
    }

    this.seats = [
      this.buildSeat(TOP_SEAT, 128, false),
      this.buildSeat(BOTTOM_SEAT, 176, true),
    ];

    // The banner is a band across the chart, so both hands stay in view around it.
    const bandY = CHART.y + CHART.h / 2;
    const scrim = this.add.rectangle(
      W / 2,
      bandY,
      W,
      CHART.h - 2,
      DESK.sunken,
      1,
    );
    this.bannerTitle = text(this, W / 2, bandY - 38, 64, "serif").setOrigin(
      0.5,
    );
    this.bannerRule = this.add.graphics();
    this.bannerRule.lineStyle(1, DESK.lineStrong, 1);
    this.bannerRule.lineBetween(W / 2 - 60, bandY + 18, W / 2 + 60, bandY + 18);
    this.bannerSubtitle = text(
      this,
      W / 2,
      bandY + 50,
      20,
      "sans",
      TEXT.ink2,
    ).setOrigin(0.5);
    this.banner = this.add.container(0, 0, [
      scrim,
      this.bannerTitle,
      this.bannerRule,
      this.bannerSubtitle,
    ]);
    this.banner.setVisible(false).setDepth(10);

    const key = Phaser.Data.Events.CHANGE_DATA_KEY + ARENA_STATE_KEY;
    this.registry.events.on(Phaser.Data.Events.SET_DATA, this.onSetData, this);
    this.registry.events.on(key, this.onArenaChange, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.registry.events.off(
        Phaser.Data.Events.SET_DATA,
        this.onSetData,
        this,
      );
      this.registry.events.off(key, this.onArenaChange, this);
    });

    const initial = this.registry.get(ARENA_STATE_KEY) as
      ArenaState | undefined;
    if (initial) this.apply(initial);
  }

  override update(): void {
    this.drawCountdown();
  }

  private onSetData(_parent: unknown, key: string, value: unknown): void {
    if (key === ARENA_STATE_KEY) this.apply(value as ArenaState);
  }

  private onArenaChange(_parent: unknown, value: unknown): void {
    this.apply(value as ArenaState);
  }

  private buildSeat(y: number, cardH: number, interactive: boolean): SeatView {
    // Portrait, in the proportions of the printed card.
    const cardW = Math.round(cardH * 0.71);
    const gap = Math.round(cardW * 0.2);
    const rowW = cardW * 3 + gap * 2;
    const left = ROW_CENTER - rowW / 2;
    const cards = [0, 1, 2].map(
      (i) =>
        new CardSlot(
          this,
          left + i * (cardW + gap),
          y + (interactive ? 8 : 0),
          cardW,
          cardH,
          interactive
            ? () => this.onIntent({ type: "select-card", index: i })
            : undefined,
        ),
    );
    return {
      label: text(this, MARGIN, y, 19, "mono"),
      detail: text(this, MARGIN, y + 28, 15, "sans", TEXT.ink3),
      total: text(this, MARGIN, y + 52, 38, "mono"),
      status: text(this, MARGIN, y + 102, 17, "sans", TEXT.ink2),
      wins: this.add.graphics(),
      cards,
      totalAnchor: { x: MARGIN, y: y + 52 },
    };
  }

  private apply(state: ArenaState): void {
    this.state = state;
    setText(this.title, state.title);
    setText(this.phase, state.phase);

    // Rounds as squares after the title: filled when played, outlined when current.
    this.rounds.clear();
    const x0 = this.title.x + this.title.width + 20;
    for (let i = 0; i < state.rounds; i += 1) {
      const x = x0 + i * 20;
      if (i < state.round) {
        this.rounds.fillStyle(DESK.ink2, 1);
        this.rounds.fillRect(x, 38, 12, 12);
      } else {
        this.rounds.lineStyle(
          1.5,
          i === state.round ? DESK.ink : DESK.lineStrong,
          1,
        );
        this.rounds.strokeRect(x + 0.75, 38.75, 10.5, 10.5);
      }
    }

    setText(this.eventLabel, state.event ? "MARKET EVENT" : "");
    setText(this.eventName, state.event?.name ?? "");
    setText(this.eventEffect, state.event?.effect ?? "");

    state.seats.forEach((seat, i) =>
      this.renderSeat(this.seats[i], seat, state),
    );
    this.drawChart(state);

    this.banner.setVisible(state.banner !== null);
    setText(this.bannerTitle, state.banner?.title ?? "");
    setText(this.bannerSubtitle, state.banner?.subtitle ?? "");

    // Only results that arrive while the arena is open float up; a reload starts quiet.
    if (!this.hasRendered) this.shownResults = state.results.length;
    this.hasRendered = true;
    if (state.results.length > this.shownResults) {
      for (const result of state.results.slice(this.shownResults))
        this.floatResult(result.pnlCents);
    }
    this.shownResults = state.results.length;
  }

  private renderSeat(
    view: SeatView | undefined,
    seat: ArenaSeat,
    state: ArenaState,
  ): void {
    if (!view) return;
    setText(view.label, seat.isYou ? `${seat.label} · you` : seat.label);
    setText(view.detail, seat.detail);
    setText(view.total, formatPnl(seat.totalCents));
    view.total.setColor(pnlColor(seat.totalCents));
    setText(view.status, seat.status);
    view.wins.clear();
    // Rounds won as filled squares in the gain colour.
    for (let i = 0; i < state.rounds; i += 1) {
      const x = view.totalAnchor.x + i * 18;
      const y = view.totalAnchor.y + 80;
      if (i < seat.roundWins) {
        view.wins.fillStyle(DESK.gain, 1);
        view.wins.fillRect(x, y, 10, 10);
      } else {
        view.wins.lineStyle(1, DESK.lineStrong, 1);
        view.wins.strokeRect(x + 0.5, y + 0.5, 9, 9);
      }
    }
    view.cards.forEach((slot, i) => {
      const selected = seat.isYou && state.selectedCard === i;
      const bid =
        seat.isYou && state.lockedMove?.index === i
          ? state.lockedMove.direction
          : null;
      slot.render(seat.cards[i], selected, seat.isYou && state.canSelect, bid);
    });
  }

  private drawChart(state: ArenaState): void {
    const g = this.chart;
    g.clear();
    const { x, y, w, h } = CHART;
    const top = y + 44;
    const height = h - 60;
    const mid = top + height / 2;
    const plotLeft = x;
    const plotWidth = w - 170;

    // Faint quarter rules and a firmer zero line, dashed like a ledger's.
    g.lineStyle(1, DESK.line, 0.7);
    for (const i of [0, 1, 3, 4])
      g.lineBetween(
        plotLeft,
        top + (height * i) / 4,
        plotLeft + plotWidth,
        top + (height * i) / 4,
      );
    g.lineStyle(1, DESK.lineStrong, 1);
    for (let dx = 0; dx < plotWidth; dx += 10)
      g.lineBetween(
        plotLeft + dx,
        mid,
        plotLeft + Math.min(plotWidth, dx + 5),
        mid,
      );
    setText(this.chartLabel, state.chartLabel.toUpperCase());

    const all = state.series.flatMap((s) => s.points);
    const span = Math.max(5, ...all.map((p) => Math.abs(p))) * 1.15;
    const capacity = Math.max(30, ...state.series.map((s) => s.points.length));
    const ordered = [...state.series].sort(
      (a, b) => Number(a.highlight) - Number(b.highlight),
    );
    for (const series of ordered) {
      if (series.points.length < 2) continue;
      g.lineStyle(
        series.highlight ? 3 : 1.5,
        series.color,
        series.highlight ? 1 : 0.4,
      );
      g.beginPath();
      series.points.forEach((p, i) => {
        const px =
          plotLeft +
          plotWidth * ((capacity - series.points.length + i) / (capacity - 1));
        const py = mid - (p / span) * (height / 2);
        if (i === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      });
      g.strokePath();
      const last = series.points[series.points.length - 1] ?? 0;
      if (series.highlight) {
        g.fillStyle(series.color, 1);
        g.fillCircle(
          plotLeft + plotWidth,
          mid - (last / span) * (height / 2),
          5,
        );
      }
    }
    this.legend.forEach((label, i) => {
      const series = state.series[i];
      if (!series) {
        setText(label, "");
        return;
      }
      const last = series.points[series.points.length - 1] ?? 0;
      setText(
        label,
        `${series.highlight ? "▶ " : ""}${series.symbol} ${last >= 0 ? "+" : "−"}${Math.abs(last).toFixed(1)} bp`,
      );
      label.setColor(Phaser.Display.Color.IntegerToColor(series.color).rgba);
      label.setAlpha(series.highlight ? 1 : 0.75);
    });
  }

  /** A rule under the header that shortens as the phase runs out, and the seconds. */
  private drawCountdown(): void {
    const g = this.countdown;
    g.clear();
    const state = this.state;
    if (!state?.deadlineMs) {
      setText(this.countdownText, "");
      return;
    }
    const now = Date.now();
    const fraction = countdownFraction(state.deadlineMs, state.phaseSecs, now);
    const late = fraction < 0.25;
    g.fillStyle(late ? DESK.loss : DESK.ink2, 1);
    g.fillRect(MARGIN, HEADER_RULE - 1, (W - MARGIN * 2) * fraction, 3);
    const secs = Math.ceil(Math.max(0, state.deadlineMs - now) / 1000);
    setText(this.countdownText, `${secs} s`);
    this.countdownText.setColor(late ? TEXT.loss : TEXT.ink);
  }

  private floatResult(pnl: readonly [number, number]): void {
    this.seats.forEach((view, i) => {
      const cents = pnl[i] ?? 0;
      const label = text(
        this,
        view.totalAnchor.x + 210,
        view.totalAnchor.y + 8,
        28,
        "mono",
        pnlColor(cents),
      );
      label.setText(formatPnl(cents)).setDepth(5);
      this.tweens.add({
        targets: label,
        y: label.y - 36,
        alpha: 0,
        duration: 1800,
        ease: "Cubic.easeOut",
        onComplete: () => label.destroy(),
      });
    });
  }
}
