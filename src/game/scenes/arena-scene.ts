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
const COLORS = {
  panel: 0x141821,
  edge: 0x262d3b,
  grid: 0x1c2230,
  zero: 0x3a4357,
  green: 0x22c55e,
  red: 0xef4444,
  accent: 0x8b5cf6,
  text: "#e8eaf0",
  muted: "#8a93a6",
};
const FONT =
  'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const CHART = { x: 32, y: 262, w: 960, h: 300 };
const RESOLUTION =
  typeof window === "undefined" ? 1 : Math.min(2, window.devicePixelRatio || 1);

function text(
  scene: Phaser.Scene,
  x: number,
  y: number,
  size: number,
  color = COLORS.text,
  bold = false,
): Phaser.GameObjects.Text {
  return scene.add
    .text(x, y, "", {
      fontFamily: FONT,
      fontSize: `${size}px`,
      color,
      fontStyle: bold ? "bold" : "normal",
    })
    .setResolution(RESOLUTION);
}

function setText(target: Phaser.GameObjects.Text, value: string): void {
  if (target.text !== value) target.setText(value);
}

const pnlColor = (cents: number) =>
  cents > 0 ? "#4ade80" : cents < 0 ? "#f87171" : COLORS.muted;

/** One card slot: frame, symbol, leverage and rarity, optionally clickable. */
class CardSlot {
  readonly container: Phaser.GameObjects.Container;
  private readonly frame: Phaser.GameObjects.Graphics;
  private readonly symbol: Phaser.GameObjects.Text;
  private readonly leverage: Phaser.GameObjects.Text;
  private readonly rarity: Phaser.GameObjects.Text;
  private readonly baseY: number;
  private lifted = false;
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
      h * 0.38,
      Math.round(h * 0.22),
      COLORS.text,
      true,
    ).setOrigin(0.5);
    this.leverage = text(
      scene,
      w / 2,
      h * 0.62,
      Math.round(h * 0.11),
      COLORS.text,
      true,
    ).setOrigin(0.5);
    this.rarity = text(
      scene,
      w / 2,
      h * 0.82,
      Math.round(h * 0.09),
      COLORS.muted,
    ).setOrigin(0.5);
    const children: Phaser.GameObjects.GameObject[] = [
      this.frame,
      this.symbol,
      this.leverage,
      this.rarity,
    ];
    if (onSelect) {
      const hit = scene.add.rectangle(w / 2, h / 2, w, h, 0xffffff, 0.001);
      hit.setInteractive();
      hit.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, () => {
        if (this.pickable) onSelect();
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
  ): void {
    const g = this.frame;
    const { w, h } = this;
    this.pickable = Boolean(card && selectable && !card.used && !card.hidden);
    if (this.hit?.input)
      this.hit.input.cursor = this.pickable ? "pointer" : false;
    g.clear();
    if (!card) {
      g.lineStyle(2, COLORS.edge, 1);
      g.strokeRoundedRect(0, 0, w, h, 14);
      setText(this.symbol, "");
      setText(this.leverage, "");
      setText(this.rarity, "");
      return;
    }
    const dim = card.used && !selected;
    this.container.setAlpha(dim ? 0.35 : 1);
    if (card.hidden) {
      g.fillStyle(0x1a1f2b, 1);
      g.fillRoundedRect(0, 0, w, h, 14);
      g.lineStyle(2, COLORS.accent, 0.6);
      g.strokeRoundedRect(0, 0, w, h, 14);
      g.lineStyle(1, COLORS.accent, 0.25);
      for (let row = 14; row < h - 8; row += 14)
        g.lineBetween(10, row, w - 10, row);
      setText(this.symbol, "?");
      setText(this.leverage, `${card.leverage}x`);
      setText(this.rarity, card.rarity);
      return;
    }
    g.fillStyle(0x161b26, 1);
    g.fillRoundedRect(0, 0, w, h, 14);
    g.fillStyle(card.color, 0.22);
    g.fillRoundedRect(0, 0, w, h * 0.55, { tl: 14, tr: 14, bl: 0, br: 0 });
    g.fillStyle(card.color, 1);
    g.fillRect(0, h * 0.55 - 3, w, 3);
    g.lineStyle(selected ? 4 : 2, selected ? 0xffffff : card.rarityColor, 1);
    g.strokeRoundedRect(0, 0, w, h, 14);
    if (selectable && !card.used && !selected) {
      g.lineStyle(1, 0xffffff, 0.25);
      g.strokeRoundedRect(4, 4, w - 8, h - 8, 11);
    }
    setText(this.symbol, card.symbol);
    setText(this.leverage, `${card.leverage}x`);
    setText(this.rarity, card.used ? `${card.rarity} · played` : card.rarity);
    this.rarity.setColor(
      Phaser.Display.Color.IntegerToColor(card.rarityColor).rgba,
    );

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
 * The match arena: both seats, their cards, the live price chart, the phase timer and
 * the market event. Everything is drawn from the `ArenaState` in the game registry.
 */
export class ArenaScene extends Phaser.Scene {
  private state: ArenaState | undefined;
  private seats: SeatView[] = [];
  private title!: Phaser.GameObjects.Text;
  private phase!: Phaser.GameObjects.Text;
  private pips!: Phaser.GameObjects.Graphics;
  private eventChip!: Phaser.GameObjects.Graphics;
  private eventName!: Phaser.GameObjects.Text;
  private eventEffect!: Phaser.GameObjects.Text;
  private ring!: Phaser.GameObjects.Graphics;
  private ringText!: Phaser.GameObjects.Text;
  private chart!: Phaser.GameObjects.Graphics;
  private chartLabel!: Phaser.GameObjects.Text;
  private legend: Phaser.GameObjects.Text[] = [];
  private banner!: Phaser.GameObjects.Container;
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
    const panels = this.add.graphics();
    panels.fillStyle(COLORS.panel, 1);
    panels.fillRoundedRect(CHART.x, CHART.y - 10, CHART.w, CHART.h + 20, 16);
    panels.lineStyle(1, COLORS.edge, 1);
    panels.strokeRoundedRect(CHART.x, CHART.y - 10, CHART.w, CHART.h + 20, 16);

    this.title = text(this, 32, 20, 22, COLORS.text, true);
    this.phase = text(this, 32, 50, 15, COLORS.muted);
    this.pips = this.add.graphics();
    this.eventChip = this.add.graphics();
    this.eventName = text(this, W / 2, 26, 17, COLORS.text, true).setOrigin(
      0.5,
      0,
    );
    this.eventEffect = text(this, W / 2, 50, 13, COLORS.muted).setOrigin(
      0.5,
      0,
    );
    this.ring = this.add.graphics();
    this.ringText = text(this, 950, 44, 18, COLORS.text, true).setOrigin(0.5);

    this.chart = this.add.graphics();
    this.chartLabel = text(this, CHART.x + 18, CHART.y + 2, 13, COLORS.muted);
    for (let i = 0; i < 6; i += 1) {
      this.legend.push(
        text(this, CHART.x + CHART.w - 18, CHART.y + 4 + i * 20, 13).setOrigin(
          1,
          0,
        ),
      );
    }

    this.seats = [
      this.buildSeat(96, 130, false),
      this.buildSeat(588, 160, true),
    ];

    const scrim = this.add.rectangle(W / 2, 384, W, 768, 0x05070b, 0.72);
    this.bannerTitle = text(this, W / 2, 350, 44, COLORS.text, true).setOrigin(
      0.5,
    );
    this.bannerSubtitle = text(this, W / 2, 410, 18, COLORS.muted).setOrigin(
      0.5,
    );
    this.banner = this.add.container(0, 0, [
      scrim,
      this.bannerTitle,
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
    this.drawRing();
  }

  private onSetData(_parent: unknown, key: string, value: unknown): void {
    if (key === ARENA_STATE_KEY) this.apply(value as ArenaState);
  }

  private onArenaChange(_parent: unknown, value: unknown): void {
    this.apply(value as ArenaState);
  }

  private buildSeat(y: number, cardH: number, interactive: boolean): SeatView {
    const cardW = Math.round(cardH * 1.18);
    const cards = [0, 1, 2].map(
      (i) =>
        new CardSlot(
          this,
          330 + i * (cardW + 22),
          y + (interactive ? 8 : 0),
          cardW,
          cardH,
          interactive
            ? () => this.onIntent({ type: "select-card", index: i })
            : undefined,
        ),
    );
    const total = text(this, 32, y + 50, 30, COLORS.text, true);
    return {
      label: text(this, 32, y + 2, 17, COLORS.text, true),
      detail: text(this, 32, y + 26, 13, COLORS.muted),
      total,
      status: text(this, 32, y + 92, 14, COLORS.muted),
      wins: this.add.graphics(),
      cards,
      totalAnchor: { x: 32, y: y + 50 },
    };
  }

  private apply(state: ArenaState): void {
    this.state = state;
    setText(this.title, state.title);
    setText(this.phase, state.phase);

    this.pips.clear();
    for (let i = 0; i < state.rounds; i += 1) {
      const done = i < state.round;
      this.pips.fillStyle(done ? COLORS.accent : COLORS.edge, 1);
      this.pips.fillCircle(32 + 7 + i * 20, 82, 6);
      if (i === state.round) {
        this.pips.lineStyle(2, COLORS.accent, 1);
        this.pips.strokeCircle(32 + 7 + i * 20, 82, 6);
      }
    }

    this.eventChip.clear();
    if (state.event) {
      this.eventChip.fillStyle(COLORS.accent, 0.18);
      this.eventChip.fillRoundedRect(W / 2 - 170, 16, 340, 58, 14);
      this.eventChip.lineStyle(1, COLORS.accent, 0.8);
      this.eventChip.strokeRoundedRect(W / 2 - 170, 16, 340, 58, 14);
    }
    setText(
      this.eventName,
      state.event ? `Market event: ${state.event.name}` : "",
    );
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
    setText(view.label, seat.isYou ? `${seat.label} (you)` : seat.label);
    setText(view.detail, seat.detail);
    setText(view.total, formatPnl(seat.totalCents));
    view.total.setColor(pnlColor(seat.totalCents));
    setText(view.status, seat.status);
    view.wins.clear();
    for (let i = 0; i < state.rounds; i += 1) {
      view.wins.fillStyle(i < seat.roundWins ? COLORS.green : COLORS.edge, 1);
      view.wins.fillRoundedRect(
        view.totalAnchor.x + i * 22,
        view.totalAnchor.y + 66,
        16,
        6,
        3,
      );
    }
    view.cards.forEach((slot, i) => {
      const selected = seat.isYou && state.selectedCard === i;
      slot.render(seat.cards[i], selected, seat.isYou && state.canSelect);
    });
  }

  private drawChart(state: ArenaState): void {
    const g = this.chart;
    g.clear();
    const { x, y, w, h } = CHART;
    const top = y + 30;
    const height = h - 40;
    const mid = top + height / 2;
    g.lineStyle(1, COLORS.grid, 1);
    for (let i = 0; i <= 4; i += 1)
      g.lineBetween(
        x + 16,
        top + (height * i) / 4,
        x + w - 16,
        top + (height * i) / 4,
      );
    g.lineStyle(1, COLORS.zero, 1);
    g.lineBetween(x + 16, mid, x + w - 16, mid);
    setText(this.chartLabel, state.chartLabel);

    const all = state.series.flatMap((s) => s.points);
    const span = Math.max(5, ...all.map((p) => Math.abs(p))) * 1.15;
    const capacity = Math.max(30, ...state.series.map((s) => s.points.length));
    const plotLeft = x + 16;
    const plotWidth = w - 150;
    const ordered = [...state.series].sort(
      (a, b) => Number(a.highlight) - Number(b.highlight),
    );
    for (const series of ordered) {
      if (series.points.length < 2) continue;
      g.lineStyle(
        series.highlight ? 3 : 1.5,
        series.color,
        series.highlight ? 1 : 0.45,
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
        `${series.highlight ? "▶ " : ""}${series.symbol} ${last >= 0 ? "+" : ""}${last.toFixed(1)} bp`,
      );
      label.setColor(Phaser.Display.Color.IntegerToColor(series.color).rgba);
      label.setAlpha(series.highlight ? 1 : 0.7);
    });
  }

  private drawRing(): void {
    const g = this.ring;
    g.clear();
    const state = this.state;
    if (!state?.deadlineMs) {
      setText(this.ringText, "");
      return;
    }
    const left = Math.max(0, state.deadlineMs - Date.now());
    const fraction =
      state.phaseSecs > 0 ? Math.min(1, left / (state.phaseSecs * 1000)) : 0;
    g.lineStyle(5, COLORS.edge, 1);
    g.strokeCircle(950, 44, 26);
    g.lineStyle(5, fraction < 0.25 ? COLORS.red : COLORS.accent, 1);
    g.beginPath();
    g.arc(
      950,
      44,
      26,
      -Math.PI / 2,
      -Math.PI / 2 + Phaser.Math.TAU * fraction,
      false,
    );
    g.strokePath();
    setText(this.ringText, String(Math.ceil(left / 1000)));
  }

  private floatResult(pnl: readonly [number, number]): void {
    this.seats.forEach((view, i) => {
      const cents = pnl[i] ?? 0;
      const label = text(
        this,
        view.totalAnchor.x + 200,
        view.totalAnchor.y + 4,
        26,
        pnlColor(cents),
        true,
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
