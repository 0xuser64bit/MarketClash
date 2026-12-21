# 0012. Run a house bot as an always-on devnet opponent

- Status: Accepted (capacity and pool superseded by [0014](0014-house-bot-pool-and-invitation-priority.md))
- Date: 2026-12-19

## Context

A match needs two wallets. A judge or first-time player who opens the site alone has
nobody to play, and an empty lobby hides everything the game does on the Ephemeral
Rollup: VRF market events, oracle price windows, commit and reveal, and settlement.
ADR 0006 chose no authority server, and the product principles allow a service only
with an ADR.

Checked on 2026-12-19:

- The program needs no trusted party to play. A bot can be an ordinary player:
  - it signs `join_match` and `delegate_match` with its own wallet;
  - it plays through the same per-match session-key scope as a browser (ADR 0006);
  - it settles with `settle_match`, which anyone may call.
- `create_match` can invite one wallet (`invited`), so a player can ask for the bot by
  name and nobody else can take that seat. `join_match` is bound to the `match_id` the
  joiner saw, so the terms cannot be swapped under it.
- A full devnet match between the bot and the browser client took about two minutes
  with 20-second windows. ER transactions took a median of about 240 ms. Onboarding
  (profile plus three starter cards) cost about 0.009 SOL. The MagicBlock devnet RPC
  granted the airdrop.

## Decision

**Code**

- The bot lives in `src/bot/`, under the module-boundary lint: it may use `src/chain`
  and `src/lib`, and never the UI or the game.
- `scripts/house-bot.ts` is only the entry point, run with `tsx` (`pnpm bot`). It passes
  `process.env` to `src/bot/config.ts`, which validates the `HOUSE_BOT_*` variables
  with zod and fails on malformed values. The script reads the environment directly,
  like the e2e script; nothing in `src/bot` does.
- It reuses the browser's own code for the lobby transactions (`src/chain/lobby.ts`),
  the autopilot timing and instructions (`src/chain/autopilot.ts`) and the chain
  clock. The bot and a player's client therefore follow the same rules.

**It is a player, not an authority**

- The bot holds only its own devnet keypair, in a mode-600 file outside the repository.
- It keeps session keys and move salts in a mode-600 JSON file, written atomically
  before each commit. The default location is `~/.config/market-clash/house-bot-data`,
  and `.house-bot/` is ignored by git in case it is pointed at the checkout.
- Its moves are hidden by the same commit and reveal as a person's. It logs a move only
  when revealing it, so whoever can read its logs learns nothing early.

**What it plays**

- It joins only **zero-stake** matches, and only those that either invite it or have
  waited unclaimed in the open lobby for `HOUSE_BOT_OPEN_AFTER` seconds (10 by default,
  lowered from 45 so a player in an empty lobby is not left waiting;
  0 turns this off).
- It plays at most six matches at once, and one per creator, so a single wallet cannot
  tie it up.
- It picks moves with `src/bot/strategy.ts`: it plays the card with the most leverage on
  the strongest recent mover, following the move three times in four.
  - `Math.random` shapes its behaviour only. VRF and the program decide outcomes.
- It cranks `request_seed`, `advance` and `finish`, settles finished matches on Solana,
  and claims its reward card when it wins.
- It reveals the stored move whose hash matches its commitment onchain.

**Devnet only**

- At start-up it compares its RPC's genesis hash with devnet's and refuses to run on any
  other cluster.
- It tops itself up from the devnet faucet.

**Operations**

- It runs on the team's Oracle Cloud VM in a Docker container (`node:26-bookworm-slim`,
  restart policy `unless-stopped`, read-only root, no capabilities), next to that host's other services and isolated from them.
- Its keypair and data directory are mounted from the host. It logs JSON lines through
  `@/lib/logger`.
- The web app learns the bot's address from `NEXT_PUBLIC_HOUSE_BOT`, and with it the
  lobby offers "Play the house bot". Without it, every other feature works.

## Consequences

- A visitor can play a complete match within a minute of landing, with no second person.
- The bot is outside the trust model:
  - If it stops or misbehaves, it only forfeits its own rounds. The deadlines let the
    other player advance and finish without it.
  - It sees nothing a player does not see.
- It adds operations: a VM, a key and its balance.
- If its data file is lost mid-match it cannot reveal, so those rounds count as
  forfeits. That is acceptable for a free devnet opponent.
- It trusts its RPC's report of a match's stake. A dishonest devnet RPC could make it
  escrow devnet SOL, which has no value.
- Running it on mainnet needs a new ADR covering stakes, key custody and a trusted RPC.
