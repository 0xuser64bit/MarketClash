# Architecture

Market Clash is one Next.js application, one Phaser runtime and one Anchor workspace in a
single repository. This document is the map; the _why_ lives in [ADRs](adr/README.md).

## System context

| Part               | Location     | Role                                                                                               |
| ------------------ | ------------ | -------------------------------------------------------------------------------------------------- |
| Web app            | `src/`       | UI shell and wallet UX; hosts the game runtime                                                     |
| Game runtime       | `src/game/`  | Phaser rendering and input; untrusted, never authoritative                                         |
| Chain client       | `src/chain/` | Instruction builders, account views, ER routing, transaction sending                               |
| Onchain program    | `anchor/`    | Authoritative rules and settlement ([onchain](onchain.md))                                         |
| House bot          | `src/bot/`   | Always-on devnet opponent; an ordinary player ([ADR 0012](adr/0012-house-bot-opponent-service.md)) |
| MagicBlock ER, VRF | external     | Real-time execution and randomness ([integrations](integrations.md))                               |

There is no database and no backend the game depends on. The one service, the house bot,
plays through the same instructions and signatures as a browser. It holds no authority,
and the game works without it. Adding any other service requires an ADR.

## Source layout

```
src/
  app/           Next.js routes: / (landing), /play, /match/[address] (and its
                 /match/[address]/proof), /leaderboard, /profile (record, your matches
                 and the collection; /collection redirects here)
  components/    React components
    game/          game-host.tsx mounts the Phaser runtime
    match/         the match room and arena-model.ts (MatchView -> ArenaState, pure)
    lobby/         onboarding, create, join and match lists
    hooks/         polling, live match feed (ER websocket), chain clock, autopilot
    wallet/        wallet button and the devnet guest wallet (ADR 0013)
  game/          Phaser runtime: no React, no Next.js, no chain SDKs
  chain/         Solana / MagicBlock client: IDL, instructions, accounts, lobby, autopilot,
                 sessions, sending, faucet, explorer links
  bot/           House bot service (Node only, ADR 0012)
  lib/           Framework-free shared utilities: logger, errors, game rules, card art
  env.ts         The only reader of process.env (validated, ADR 0003)
  instrumentation.ts  Server error logging hook
scripts/         Node entry points: house bot, card art generator, devnet e2e, IDL sync
public/cards/    Generated card art and metadata (pnpm cards:generate; ADR 0008)
```

## Dependency rules

```
app, components ──► lib, env, chain, game (types only)
game            ──► lib, phaser
chain           ──► lib, env
bot             ──► chain, lib, env
lib             ──► env
```

- The UI never imports Phaser values statically. `GameHost` loads `@/game/create-game`
  with a dynamic `import()` so Phaser stays out of the server and initial bundles.
- `src/game` and `src/chain` never import each other. The app layer is the only place
  where rendering and chain state meet.
- Cross-directory imports use the `@/` alias. Exception: `src/env.ts` and the modules
  it imports are loaded by `next.config.ts`, where the alias does not resolve, so they use
  relative imports.

All of the above is enforced by ESLint (`eslint.config.mjs`, "Module boundaries"). If a
rule blocks a change, revisit the design or write an ADR; do not disable the rule inline.

## Runtime lifecycles

- **Next.js** renders the shell. Pages are server components unless they need browser APIs.
- **Phaser** is created by `GameHost` after mount and destroyed on unmount; see
  [ADR 0004](adr/0004-game-runtime-boundary.md). The match room pushes an `ArenaState`
  through `GameHandle.setState`, and the scene sends back a `select-card` intent.
  Loading is bounded: a card face gets 5 s and one retry, then the board opens without
  that art. If there is still no board after 12 s, `GameHost` says so and offers a reload.
- **A live match** is read from Solana until it is delegated, then from its ER over a
  websocket, with a 2 s polling fallback (`useMatch`). The Solana copy of a delegated
  match is the state at delegation time, so the UI never acts on it (`live: false`).
- **Automatic actions** (reveal at the window close, deadline cranks, return to Solana)
  come from one pure function, `nextAutoAction`. The browser runs it through
  `useAutopilot` and the house bot through its own loop.
- **Session keys and move salts** live in `localStorage`, or in a file for the bot
  (`src/chain/session.ts`). React reads them with `useSyncExternalStore` and a `null`
  server snapshot, so prerendering never touches storage.
- **Sent transactions** are listed per match in `localStorage` (`src/chain/activity.ts`),
  capped, so the match room can write them and the proof page can show them, also after a
  reload. They are for display only.

## Cross-cutting concerns

| Concern       | Where                                     | Notes                                                        |
| ------------- | ----------------------------------------- | ------------------------------------------------------------ |
| Configuration | `src/env.ts`, `.env.example`              | Validated at `next dev` / `next build` start.                |
| Logging       | `src/lib/logger.ts`                       | JSON lines on the server, objects in the browser.            |
| Errors        | `src/lib/errors.ts`, `src/app/*error.tsx` | `AppError` codes; users only ever see a digest.              |
| Server errors | `src/instrumentation.ts`                  | `onRequestError` logs with digest; headers are never logged. |
