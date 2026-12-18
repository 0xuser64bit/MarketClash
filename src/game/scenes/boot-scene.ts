import Phaser from "phaser";

export const BOOT_SCENE_KEY = "Boot";

/**
 * Entry scene. Intentionally empty: it exists so the runtime has a scene lifecycle to
 * start and shut down. Asset loading and gameplay scenes are added with real features.
 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super(BOOT_SCENE_KEY);
  }
}
