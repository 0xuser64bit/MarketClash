# 0004. Phaser game runtime boundary

- Status: Accepted
- Date: 2026-12-18

## Context

Market Clash renders matches with Phaser 4 (4.3.0, verified 2026-12-18) inside a Next.js
app. Phaser owns a canvas, a game loop and WebGL resources. React owns the page and
re-renders and remounts freely: StrictMode mounts, unmounts and remounts every effect
in development, and client-side navigation unmounts pages. Phaser's `game.destroy()` is
deferred to the next loop step and emits `DESTROY` when done, including for a game
destroyed before it finished booting (checked in `src/core/Game.js`).

Blockchain transactions and authoritative match decisions must not depend on rendering
code, which runs on an untrusted client.

## Decision

- **`src/game/`** contains the Phaser runtime. Its single entry point is
  `createGame({ parent })`, which returns a `GameHandle` with `ready` and an idempotent
  `destroy(): Promise<void>` that resolves on Phaser's `DESTROY` event.
- **`src/game/` imports no React, Next.js, Solana, Anchor or MagicBlock code**, and nothing
  from the UI layer. ESLint enforces this.
- **`src/components/game/game-host.tsx`** is the only React component that touches the
  runtime. It loads it with a dynamic `import()` after mount (Phaser touches `window` at
  import time and is large), creates exactly one game per mount, never creates a game
  after cleanup, and destroys it on unmount. It holds no game state.
- **Data flow, for when gameplay exists:** the app layer gives the runtime the state to
  render, and the runtime reports player _intent_ (for example "play card X"). The runtime
  never signs, sends transactions, reads keys or decides outcomes. The concrete bridge
  (typed commands and events on the handle) is designed with the first gameplay feature.
- **Testing:** lifecycle tests boot a real `Phaser.HEADLESS` game under jsdom, using shims
  adapted from Phaser's own test setup (`src/game/testing/phaser-jsdom.ts`). The React host
  is tested with an injected fake runtime, including StrictMode. Rendering is verified in a
  browser.

## Consequences

- Gameplay code can be unit-tested without React, and UI can be tested without Phaser.
- Any new channel between React and Phaser goes through `GameHandle`, so it stays visible
  and reviewable.
- Phaser's skills ship inside the `phaser` package and match the installed version;
  upgrading Phaser updates them too.
- Known Phaser behaviour: `game.isRunning` is never reset by `destroy()`. Use
  `game.loop.running` as the teardown signal.
