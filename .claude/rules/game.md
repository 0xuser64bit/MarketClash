---
paths:
  - "src/game/**"
  - "src/components/game/**"
---

# Game runtime rules

- Load the `phaser4-core` skill before writing Phaser code. Topic skills it links to are
  at `node_modules/phaser/skills/<topic>/SKILL.md`. Phaser 4 is not Phaser 3.
- `src/game` is framework-free TypeScript: no React, Next, chain code or UI imports
  (lint-enforced). Pass configuration in through `createGame` options.
- The game renders and collects input. It never decides outcomes, rolls randomness that
  matters, holds keys or talks to the chain. It emits intents; state comes back in.
- Lifecycle contract (`create-game.ts`): `createGame` returns a `GameHandle`;
  `destroy()` is idempotent and resolves when Phaser has torn down (destroy is deferred
  to the next loop step). `game.isRunning` is never reset: use `game.loop.running`.
- `GameHost` owns mount and dispose. It must survive StrictMode double mount and rapid
  navigation with exactly one canvas; keep its tests passing.
- Tests run Phaser in `HEADLESS` mode under jsdom with `@/game/testing/phaser-jsdom`.
  Test scene logic headless; keep visual checks for the browser.
- Report failures as `AppError("GAME_RUNTIME", …)` and log through the host's child logger.
