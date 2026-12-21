// Must be imported before Phaser.
import "@/game/testing/phaser-jsdom";
import Phaser from "phaser";
import { afterEach, describe, expect, it } from "vitest";
import type { ArenaIntent, ArenaState } from "@/game/arena-state";
import { createGame, type GameHandle } from "@/game/create-game";
import {
  ARENA_SCENE_KEY,
  cardTextureKey,
  countdownFraction,
} from "./arena-scene";

let handles: GameHandle[] = [];

afterEach(async () => {
  await Promise.all(handles.map((handle) => handle.destroy()));
  handles = [];
  document.body.replaceChildren();
});

async function mount(state: ArenaState) {
  const parent = document.createElement("div");
  document.body.append(parent);
  const intents: ArenaIntent[] = [];
  const handle = createGame({
    parent,
    renderer: "headless",
    onIntent: (intent) => intents.push(intent),
  });
  handles.push(handle);
  handle.setState(state);
  await handle.ready;
  await new Promise((resolve) => setTimeout(resolve, 50));
  const scene = handle.game.scene.getScene(ARENA_SCENE_KEY);
  return { handle, scene, intents };
}

/** Every object in the scene, containers flattened. */
function objects(scene: Phaser.Scene): Phaser.GameObjects.GameObject[] {
  const walk = (
    list: Phaser.GameObjects.GameObject[],
  ): Phaser.GameObjects.GameObject[] =>
    list.flatMap((o) =>
      o instanceof Phaser.GameObjects.Container ? [o, ...walk(o.list)] : [o],
    );
  return walk(scene.children.list);
}

/** The click targets of the local player's three cards, left to right. */
function cardHits(scene: Phaser.Scene) {
  return objects(scene).filter(
    (o): o is Phaser.GameObjects.Rectangle =>
      o instanceof Phaser.GameObjects.Rectangle && o.input !== null,
  );
}

const texts = (scene: Phaser.Scene) =>
  objects(scene).flatMap((o) =>
    o instanceof Phaser.GameObjects.Text ? [o.text] : [],
  );

const visibleTexts = (scene: Phaser.Scene) =>
  objects(scene).flatMap((o) =>
    o instanceof Phaser.GameObjects.Text && o.visible ? [o.text] : [],
  );

const click = (hit: Phaser.GameObjects.Rectangle) =>
  hit.emit(Phaser.Input.Events.GAMEOBJECT_POINTER_UP);

describe("ArenaScene", () => {
  it("emits select-card for an unplayed card while selection is open", async () => {
    const { scene, intents } = await mount(arenaState({}));
    const hits = cardHits(scene);
    expect(hits).toHaveLength(3);
    click(hits[2] as Phaser.GameObjects.Rectangle);
    expect(intents).toEqual([{ type: "select-card", index: 2 }]);
  });

  it("ignores clicks when selection is closed or the card was played", async () => {
    const { handle, scene, intents } = await mount(
      arenaState({ canSelect: false }),
    );
    const hits = cardHits(scene);
    click(hits[0] as Phaser.GameObjects.Rectangle);

    handle.setState(arenaState({ canSelect: true, usedCard: 1 }));
    click(hits[1] as Phaser.GameObjects.Rectangle);
    expect(intents).toEqual([]);
  });

  it("floats PnL only for results that arrive while it is open", async () => {
    const earlier = { round: 0, pnlCents: [-1_234, 5_678] as const };
    const { handle, scene } = await mount(arenaState({ results: [earlier] }));
    expect(texts(scene)).not.toContain("+$56.78");

    handle.setState(
      arenaState({
        results: [earlier, { round: 1, pnlCents: [2_500, -700] as const }],
      }),
    );
    expect(texts(scene)).toEqual(expect.arrayContaining(["+$25.00", "−$7.00"]));
  });

  it("prints each card's leverage and grade, and nothing on a face-down card", async () => {
    const base = arenaState({});
    const [rival, you] = base.seats;
    const { scene } = await mount({
      ...base,
      seats: [
        {
          ...rival,
          cards: rival.cards.map((c, i) =>
            i === 0 ? { ...c, hidden: true } : c,
          ),
        },
        {
          ...you,
          cards: you.cards.map((c, i) =>
            i === 2
              ? {
                  ...c,
                  symbol: "BONK",
                  leverage: 50,
                  grade: 3,
                  rarity: "Legendary",
                }
              : c,
          ),
        },
      ],
    });
    const all = texts(scene);
    // Five face-up cards: the face-down one prints no symbol.
    expect(all.filter((t) => t === "SOL")).toHaveLength(4);
    expect(all).toEqual(expect.arrayContaining(["BONK", "50×", "LEGENDARY"]));
    const sizes = (label: string) =>
      objects(scene).flatMap((o) =>
        o instanceof Phaser.GameObjects.Text && o.text === label
          ? [Number.parseFloat(String(o.style.fontSize))]
          : [],
      );
    // A four-letter symbol sets smaller than a three-letter one on the same row: the
    // largest SOL is on your (larger) cards, where BONK sits too.
    const yourSol = Math.max(...sizes("SOL"));
    expect(sizes("BONK")[0]).toBeLessThan(yourSol);
  });

  it("marks the played card in its grade line", async () => {
    const { scene } = await mount(arenaState({ usedCard: 0 }));
    expect(texts(scene)).toContain("PLAYED");
  });

  it("stamps the locked card with its side, and lifts the stamp next round", async () => {
    const { handle, scene } = await mount(
      arenaState({ lockedMove: { index: 1, direction: 0 } }),
    );
    // The symbol leaves the cartouche and the side takes it.
    expect(visibleTexts(scene)).toContain("LONG");
    expect(visibleTexts(scene).filter((t) => t === "SOL")).toHaveLength(5);

    handle.setState(arenaState({ lockedMove: { index: 1, direction: 1 } }));
    expect(visibleTexts(scene)).toContain("SHORT");

    handle.setState(arenaState({}));
    expect(visibleTexts(scene)).not.toContain("SHORT");
    expect(visibleTexts(scene).filter((t) => t === "SOL")).toHaveLength(6);
  });
  it("maps a card's symbol and printing grade to its printed texture key", () => {
    expect(cardTextureKey("SOL", 0)).toBe("card-0-0");
    expect(cardTextureKey("BTC", 2)).toBe("card-1-2");
    expect(cardTextureKey("JUP", 3)).toBe("card-5-3");
    expect(cardTextureKey("BONK", 9)).toBe("card-3-3");
    expect(cardTextureKey("NOPE", 0)).toBeNull();
  });
});

describe("countdownFraction", () => {
  it("runs from 1 to 0 over the phase and never leaves that range", () => {
    expect(countdownFraction(20_000, 20, 0)).toBe(1);
    expect(countdownFraction(20_000, 20, 15_000)).toBe(0.25);
    expect(countdownFraction(20_000, 20, 25_000)).toBe(0);
    expect(countdownFraction(60_000, 20, 0)).toBe(1);
    expect(countdownFraction(20_000, 0, 0)).toBe(0);
  });
});

function arenaState(
  overrides: Partial<ArenaState> & { usedCard?: number },
): ArenaState {
  const { usedCard, ...rest } = overrides;
  const card = (used: boolean) => ({
    symbol: "SOL",
    color: 0x6b4bc9,
    ink: 0x452b8f,
    grade: 0,
    rarity: "Common",
    rarityColor: 0x6f6a60,
    leverage: 20,
    used,
  });
  const seat = (isYou: boolean) => ({
    label: isYou ? "You" : "Rival",
    detail: "Rating 1000",
    totalCents: 0,
    roundWins: 0,
    status: "Choosing",
    cards: [0, 1, 2].map((i) => card(isYou && i === usedCard)),
    isYou,
  });
  return {
    title: "Round 1 of 3",
    phase: "Commit",
    round: 0,
    rounds: 3,
    event: null,
    deadlineMs: null,
    phaseSecs: 30,
    seats: [seat(false), seat(true)],
    chartLabel: "Change since window open",
    series: [],
    results: [],
    selectedCard: null,
    lockedMove: null,
    canSelect: true,
    banner: null,
    ...rest,
  };
}
