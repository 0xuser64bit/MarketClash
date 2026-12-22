// Must be imported before Phaser.
import "./testing/phaser-jsdom";
import Phaser from "phaser";
import { afterEach, describe, expect, it } from "vitest";
import { createGame, type GameHandle } from "./create-game";
import type { ArenaState } from "./arena-state";
import { ARENA_SCENE_KEY, type ArenaScene } from "./scenes/arena-scene";

let handles: GameHandle[] = [];

function mount() {
  const parent = document.createElement("div");
  document.body.append(parent);
  const handle = createGame({ parent, renderer: "headless" });
  handles.push(handle);
  return { parent, handle };
}

afterEach(async () => {
  await Promise.all(handles.map((handle) => handle.destroy()));
  handles = [];
  document.body.replaceChildren();
});

describe("createGame", () => {
  it("boots the runtime and starts the arena", async () => {
    const { handle } = mount();

    await handle.ready;
    await waitForFrame();

    expect(handle.game.loop.running).toBe(true);
    expect(handle.game.scene.isActive(ARENA_SCENE_KEY)).toBe(true);
  });

  it("never waits forever for a card face that does not download", async () => {
    const { handle } = mount();
    await handle.ready;
    const scene = handle.game.scene.getScene<ArenaScene>(ARENA_SCENE_KEY);
    // Phaser's default timeout is 0: no limit.
    const timeout = scene.load.xhr.timeout ?? 0;
    expect(timeout).toBeGreaterThan(0);
    const attempts = scene.load.maxRetries + 1;
    expect(timeout * attempts).toBeLessThan(12_000);
  });

  it("renders state set before and after the scene starts", async () => {
    const { handle } = mount();
    handle.setState(arenaState({ title: "Round 1 of 3" }));
    await handle.ready;
    await waitForFrame();
    const scene = handle.game.scene.getScene(ARENA_SCENE_KEY) as ArenaScene;
    const collect = (objects: Phaser.GameObjects.GameObject[]): string[] =>
      objects.flatMap((o) =>
        o instanceof Phaser.GameObjects.Text
          ? [o.text]
          : o instanceof Phaser.GameObjects.Container
            ? collect(o.list)
            : [],
      );
    const texts = () => collect(scene.children.list);
    expect(texts()).toContain("Round 1 of 3");

    handle.setState(
      arenaState({
        title: "Round 2 of 3",
        banner: { title: "You win", subtitle: "+$12.00" },
      }),
    );
    expect(texts()).toContain("Round 2 of 3");
    expect(texts()).toContain("You win");
  });

  it("disposes cleanly: emits DESTROY, stops the loop and removes its DOM", async () => {
    const { parent, handle } = mount();
    await handle.ready;
    expect(parent.querySelector("canvas")).toBe(handle.game.canvas);

    let destroyEvents = 0;
    handle.game.events.on(
      Phaser.Core.Events.DESTROY,
      () => (destroyEvents += 1),
    );

    await handle.destroy();

    expect(destroyEvents).toBe(1);
    // Phaser never resets game.isRunning; the stopped loop is the teardown signal.
    expect(handle.game.loop.running).toBe(false);
    expect(parent.querySelector("canvas")).toBeNull();
  });

  it("is idempotent and safe to destroy before READY", async () => {
    const { handle } = mount();

    const first = handle.destroy();
    expect(handle.destroy()).toBe(first);

    await expect(first).resolves.toBeUndefined();
    expect(handle.game.loop.running).toBe(false);
  });

  it("refuses a parent that is not attached to the document", () => {
    expect(() => createGame({ parent: document.createElement("div") })).toThrow(
      /not attached/,
    );
  });
});

function waitForFrame() {
  return new Promise((resolve) => setTimeout(resolve, 50));
}

function arenaState(overrides: Partial<ArenaState>): ArenaState {
  const card = {
    symbol: "SOL",
    color: 0x6b4bc9,
    ink: 0x452b8f,
    grade: 0,
    rarity: "Common",
    rarityColor: 0x6f6a60,
    leverage: 20,
    used: false,
  };
  const seat = (isYou: boolean) => ({
    label: isYou ? "You" : "Rival",
    detail: "Rating 1000",
    totalCents: 0,
    roundWins: 0,
    status: "Choosing",
    cards: [card, card, card],
    isYou,
  });
  return {
    title: "Round 1 of 3",
    phase: "Commit",
    round: 0,
    rounds: 3,
    event: { name: "Calm", effect: "No modifier." },
    deadlineMs: Date.now() + 30_000,
    phaseSecs: 30,
    seats: [seat(false), seat(true)],
    chartLabel: "Change since window open",
    series: [
      { symbol: "SOL", color: 0x6b4bc9, points: [0, 1, 2], highlight: true },
    ],
    results: [],
    selectedCard: null,
    lockedMove: null,
    canSelect: true,
    banner: null,
    ...overrides,
  };
}
