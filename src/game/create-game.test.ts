// Must be imported before Phaser.
import "./testing/phaser-jsdom";
import Phaser from "phaser";
import { afterEach, describe, expect, it } from "vitest";
import { createGame, type GameHandle } from "./create-game";
import { BOOT_SCENE_KEY } from "./scenes/boot-scene";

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
  it("boots the runtime and starts the boot scene", async () => {
    const { handle } = mount();

    await handle.ready;
    await waitForFrame();

    expect(handle.game.loop.running).toBe(true);
    expect(handle.game.scene.isActive(BOOT_SCENE_KEY)).toBe(true);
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
