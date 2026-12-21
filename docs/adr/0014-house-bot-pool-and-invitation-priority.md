# 0014. Run a house bot pool and answer invitations first

- Status: Accepted
- Date: 2026-12-21

## Context

Players reported waiting for the house bot to take a fresh invitation, especially right
after another house match. In the service from [ADR 0012](0012-house-bot-opponent-service.md)
one bot wallet served every house match. Three things held that seat:

- `run()` awaited `upkeep()` (balance, faucet, profile and cards) before subscribing to
  invitations, so a slow RPC or faucet request delayed hearing a player.
- `tryJoin` refused any new match from a creator while the bot held an unfinished match
  with that creator, even when the player had directly invited the bot.
- The pool was capped at six concurrent matches on a single wallet.

Devnet's RPC can also take seconds to answer program-wide account scans, so the bot
cannot rely on one wallet or one scan path when someone is waiting at the table.

## Decision

- **Invitations first.** The service subscribes to invitations and starts scanning
  before upkeep runs; upkeep runs alongside on the same loop and can be nudged when a
  seat is waiting on missing cards. The scan interval is one second.
- **Invitations bypass the per-creator check.** `shouldAttemptJoin` in
  `src/bot/strategy.ts` allows a direct invitation from a busy creator; only untaken
  open seats keep the one-per-creator bound so a single wallet cannot tie the bot up
  without asking. The global cap rises to twelve concurrent matches.
- **A pool of ordinary bots.** `HOUSE_BOT_KEYPAIRS` takes a comma-separated list of
  keypair files; each worker gets its own data directory (`bot-1`, `bot-2`, …) and runs
  the same `HouseBot` loop. The single `HOUSE_BOT_KEYPAIR` remains the default.
- **The app spreads house matches across the pool.** `NEXT_PUBLIC_HOUSE_BOTS` lists the
  extra addresses (comma-separated, with `NEXT_PUBLIC_HOUSE_BOT` kept as the first).
  A new house match invites one configured bot at random; every address in the list is
  labelled "House bot" wherever seats are named.

## Consequences

- A blocked or busy single bot no longer stalls a direct invitation; adding more keys
  increases capacity and provides a spare wallet when one is restarting.
- Each worker is still an ordinary player: it signs with its own key, onboards itself,
  and is bounded by the same program rules. No program change or new trust assumption.
- Operators must fund and onboard every worker key. Workers share a host and image but
  keep separate data directories and session keys.
- Two workers can race to take the same open (non-invited) seat; the program accepts
  one join and the loser backs off. Direct invitations go to exactly one worker.
