---
name: game-change
description: "Workflow for changing the Phaser 4 runtime in src/game or its React host in src/components/game, such as scenes, game config, assets, input and lifecycle, with headless tests and a browser mount and dispose check. Use for any change in those directories."
argument-hint: "<change>"
---

# Game runtime change

Change: $ARGUMENTS

1. **Load knowledge.** Read the `phaser4-core` skill, then each topic skill it points to,
   at `node_modules/phaser/skills/<topic>/SKILL.md`. Phaser 4 APIs differ from Phaser 3.
   Check against `node_modules/phaser/types/phaser.d.ts`.
2. **Keep the boundary** (`.claude/rules/game.md`, ADR 0004).
   - The game renders state and emits player intents.
   - It never decides outcomes, uses randomness that matters, or touches keys or the chain.
   - Configuration comes in through `createGame` options.
3. **Structure.**
   - Each scene is a class in `src/game/scenes/<name>-scene.ts` with an exported key
     constant, registered in `create-game.ts`.
   - Keep game logic in plain functions or classes that need no running scene, so they can
     be tested directly.
4. **Test headless.** Follow `src/game/create-game.test.ts`:
   - Import `./testing/phaser-jsdom` before Phaser.
   - Call `createGame({ parent, renderer: "headless" })` and `await handle.ready`.
   - Assert scene state, then `await handle.destroy()` and expect
     `handle.game.loop.running` to be `false`.
   - For `GameHost`, pass a fake `loadRuntime`, as in `game-host.test.tsx`.
5. **Run checks:** `pnpm check` and `pnpm build`.
6. **Check the lifecycle in a real browser.** Start the `web` preview from
   `.claude/launch.json` and open `/play`.
   - There is exactly one `canvas`.
   - After client-side navigation to `/` there are zero canvases.
   - Back on `/play` there is one canvas again.
   - Toggle between the two pages about ten times quickly. Afterwards there is still one
     canvas, the console has no errors, and the WebGL context is not lost.
7. Commit with `/commit-step`, scope `game`.
