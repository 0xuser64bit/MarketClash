import Phaser from "phaser";
import { AppError } from "@/lib/errors";
import {
  ARENA_STATE_KEY,
  type ArenaIntent,
  type ArenaState,
} from "./arena-state";
import { ARENA_READY_EVENT, ArenaScene } from "./scenes/arena-scene";

/**
 * The only entry point into the Phaser runtime.
 *
 * Rules for src/game (enforced by ESLint): no React, no Next.js, no Solana or MagicBlock
 * SDKs. The runtime renders state it is given and reports player intent; it never signs,
 * sends transactions or decides authoritative match outcomes.
 */

export const GAME_WIDTH = 1024;
export const GAME_HEIGHT = 768;

/**
 * Phaser waits forever for a request that never answers, and the arena waits for every
 * card face. Give each file one retry, then open the board without its art: a slot with
 * no texture still shows the symbol, leverage and grade. The worst case (about 10 s)
 * stays under the host's stall notice and well inside a 30 s commit phase.
 */
const LOADER = { timeout: 5_000, maxRetries: 1 };

export interface CreateGameOptions {
  /** Element the canvas is appended to. Must be attached to the document. */
  parent: HTMLElement;
  /** `"headless"` runs without a renderer; used by tests. Defaults to `"auto"`. */
  renderer?: "auto" | "headless";
  /** Receives player input (card picks); the host decides what to do with it. */
  onIntent?: (intent: ArenaIntent) => void;
}

export interface GameHandle {
  readonly game: Phaser.Game;
  /** Resolves when Phaser emits READY (renderer and textures booted; scenes start next). */
  readonly ready: Promise<void>;
  /** Replaces the state the arena renders. Safe to call before the scene starts. */
  setState(state: ArenaState): void;
  /**
   * Tears the game down and removes its canvas. Idempotent. Resolves after Phaser emits
   * DESTROY, which happens on the next loop step (also when called before READY).
   */
  destroy(): Promise<void>;
}

export function createGame({
  parent,
  renderer = "auto",
  onIntent,
}: CreateGameOptions): GameHandle {
  if (!parent.isConnected) {
    throw new AppError(
      "GAME_RUNTIME",
      "Game parent element is not attached to the document.",
    );
  }

  const game = new Phaser.Game({
    type: renderer === "headless" ? Phaser.HEADLESS : Phaser.AUTO,
    parent,
    width: GAME_WIDTH,
    height: GAME_HEIGHT,
    backgroundColor: "#f3f1ec",
    banner: false,
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    loader: LOADER,
    scene: [new ArenaScene(onIntent)],
    ...(renderer === "headless" && { audio: { noAudio: true } }),
  });

  // Ready means the arena finished preloading its card faces and laid out the scene:
  // the host reveals the canvas only once there is a complete board to show.
  const ready = new Promise<void>((resolve) => {
    let booted = false;
    let sceneReady = false;
    const check = () => {
      if (booted && sceneReady) resolve();
    };
    game.events.once(Phaser.Core.Events.READY, () => {
      booted = true;
      check();
    });
    game.events.once(ARENA_READY_EVENT, () => {
      sceneReady = true;
      check();
    });
  });

  let destroyed: Promise<void> | undefined;

  return {
    game,
    ready,
    setState(state) {
      game.registry.set(ARENA_STATE_KEY, state);
    },
    destroy() {
      destroyed ??= new Promise<void>((resolve) => {
        game.events.once(Phaser.Core.Events.DESTROY, () => resolve());
        game.destroy(true);
      });
      return destroyed;
    },
  };
}
