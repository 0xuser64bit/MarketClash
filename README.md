# Market Clash

**Trade the market as a card battle.** Market Clash is a competitive 1v1 collectible card
game on Solana. Every card is a leveraged position on a real asset. Each round you play
one, call long or short on live oracle prices, and out-earn your opponent. Matches run in
real time on MagicBlock Ephemeral Rollups, randomness comes from MagicBlock VRF, and
stakes and reward cards settle on Solana.

**Play now:** [market-clash-game.vercel.app](https://market-clash-game.vercel.app) —
devnet only. The built-in guest wallet and faucet get you playing in seconds, and the house
bot is always there to play.

## How a match plays

1. **Get cards.** Connect a wallet, or use the built-in devnet guest wallet. One click
   requests devnet SOL, creates a profile and mints three Common cards (SOL, BTC and ETH at
   20x) in a single transaction.
2. **Create or join.** Pick a three-card loadout, a price window of 10–60 s, an optional
   SOL stake and an opponent (house bot, anyone, or an invited wallet). Joining also
   delegates the match to the creator's chosen Ephemeral Rollup in the same transaction.
3. **Three rounds on the ER.** Each round is a 30 s commit phase, a 10–60 s price window
   and a 20 s reveal:
   - **Commit:** pick an unplayed card and a side; only a `sha256` commitment goes onchain.
   - **Price window:** the program snapshots MagicBlock's Pyth Lazer oracle prices while
     both players watch the live chart.
   - **Reveal:** moves open automatically; the program scores price change × leverage,
     adjusted by the round's VRF market event and capped by the card's stop-loss and
     take-profit.
   - Moves are signed by a per-match session key: no wallet pop-ups and no fees mid-match.
4. **Settle on Solana.** The match commits back to Solana. Anyone can settle it: the pot
   goes to the winner, a draw or void refunds both stakes, and ratings update. The winner
   mints a reward card whose asset and rarity are rolled from the match's VRF seed (Common
   50%, Rare 30%, Epic 15%, Legendary 5%).

Higher total PnL after three rounds wins; round wins break a tie. A seat that misses a
commit or reveal forfeits the round.

## What is in the product

| Area        | What exists                                                                                                      |
| ----------- | ---------------------------------------------------------------------------------------------------------------- |
| Cards       | 6 assets (SOL, BTC, ETH, BONK, WIF, JUP) × 4 rarities, Token-2022 NFTs with onchain metadata and art             |
| Lobby       | Onboarding, nearest-ER selection by measured latency, open, invite and house-bot matches, stakes                 |
| Match       | Phaser arena with cards, live chart, timer, events and results; move rail underneath; automatic reveal           |
| Proof       | Its own page per match: explorer links for the transactions you sent from it, on Solana and the ER, with latency |
| Profile     | Your record, every match you played and the collection: each card with art, leverage, serial and origin          |
| Leaderboard | All profiles by rating, from the program's accounts                                                              |
| House bot   | Always-on opponent on the team's VM ([ADR 0012](docs/adr/0012-house-bot-opponent-service.md))                    |

## Onchain

| What               | Where                                                                                                                                             |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Program (devnet)   | [`9XvWmQJ3LhWn9N2BPJPSh2XrjPeVRpGSqMBJqzkwQuY4`](https://explorer.solana.com/address/9XvWmQJ3LhWn9N2BPJPSh2XrjPeVRpGSqMBJqzkwQuY4?cluster=devnet) |
| Ephemeral Rollups  | MagicBlock devnet validators in the US, EU and Asia; the lobby picks the nearest                                                                  |
| House bot (devnet) | [`CYvKy977Fqw2rwNAGYUJkiNeJ3RyAxvTom3xaiNqxr54`](https://explorer.solana.com/address/CYvKy977Fqw2rwNAGYUJkiNeJ3RyAxvTom3xaiNqxr54?cluster=devnet) |

Every match has an **Onchain proof** page linking the match on Solana and on the ER, and
each transaction you sent from the match room with its measured latency.

## Stack

Next.js 16 + React 19 + TypeScript 6 · Phaser 4 · Anchor 1.2 (Rust) · MagicBlock
Ephemeral Rollups SDK 0.20, VRF, real-time pricing oracle · web3.js 1.x ·
wallet-adapter · Vitest · LiteSVM

## Quick start

```bash
pnpm install
pnpm dev          # http://localhost:3000 (devnet by default)
pnpm check        # format, lint, types, tests, skill lock
pnpm anchor:check # program fmt, clippy, LiteSVM tests, deploy build
```

To play locally against your own bot, see [development](docs/development.md#playing-locally).

## Documentation

| Document                               | Read it when                                                      |
| -------------------------------------- | ----------------------------------------------------------------- |
| [Architecture](docs/architecture.md)   | Crossing directories or touching Solana, MagicBlock, wallets/keys |
| [Onchain program](docs/onchain.md)     | Working in `anchor/`                                              |
| [Design](docs/design.md)               | Changing how any screen looks or reads                            |
| [Development](docs/development.md)     | Setting up, local play, deploying, troubleshooting                |
| [Decisions (ADRs)](docs/adr/README.md) | Wondering why something is the way it is                          |

## Principles and limits

- **Outcomes are decided onchain.** The client renders and proposes; the program checks
  ownership, deadlines, commitments, prices and scores.
- **Randomness is verifiable.** Market events and reward rolls come only from MagicBlock
  VRF through an authenticated callback.
- **Value settles on Solana.** Stakes sit in a program vault, cards are Solana NFTs, and the
  ER holds only the live match. There is no backend the game depends on and no database.
- **Devnet only.** Stakes are devnet SOL with no value. Mainnet would need an audit and a
  new ADR.
- **Guest wallet.** Its key lives in browser local storage, so it refuses to work anywhere
  but devnet.
- **House bot.** It plays only free matches, one live match per opponent.
