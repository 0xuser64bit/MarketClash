# Product

Market Clash is a competitive 1v1 card game where every card is a leveraged position on
a real asset. Two players bring three cards each, call long or short on live prices
round by round, and the higher PnL wins. It runs on Solana devnet with MagicBlock
Ephemeral Rollups. It is built for the MagicBlock Solana Blitz hackathon, whose theme is
"Play the Market: Entertainment Finance".

**Live:** [market-clash-game.vercel.app](https://market-clash-game.vercel.app) ·
**Program:** `9XvWmQJ3LhWn9N2BPJPSh2XrjPeVRpGSqMBJqzkwQuY4` (devnet)

## How a match plays

1. **Get cards.**
   - Connect any wallet, or use the built-in devnet guest wallet.
   - One click requests devnet SOL, creates a profile and mints three Common cards:
     SOL, BTC and ETH at 20x. One transaction, one signature.
2. **Create or join.**
   - Pick a three-card loadout, a price window of 10 to 60 s, and an optional SOL stake.
   - Choose an opponent: the house bot, anyone, or one invited wallet.
   - Joining also delegates the match to the creator's chosen Ephemeral Rollup, in the
     same transaction.
3. **Three rounds on the ER.** Each round:
   - **Commit** (30 s): pick an unplayed card and a side. Only a hash goes onchain, so
     nobody can copy you.
   - **Price window**: the program snapshots MagicBlock's real-time oracle prices (Pyth
     Lazer), and both players watch the live chart.
   - **Reveal**: moves open automatically at the window close, and the program scores
     them: price change × leverage, adjusted by that round's VRF market event, capped by
     the card's stop-loss and take-profit.
   - Moves are signed by a per-match session key, so there are no wallet pop-ups and no
     fees mid-match.
4. **Settle on Solana.**
   - The match commits back to Solana.
   - Anyone can settle it: the pot goes to the winner, a draw or void refunds both,
     ratings update.
   - The winner mints a reward card whose asset and rarity are rolled from the match's
     VRF seed (Common 50%, Rare 30%, Epic 15%, Legendary 5%).

The higher total PnL after three rounds wins, and round wins break a tie. A seat that
misses a commit or reveal forfeits that round, so a player who walks away cannot stall
the other.

## What is in the product

| Area        | What exists                                                                                                              |
| ----------- | ------------------------------------------------------------------------------------------------------------------------ |
| Cards       | 6 assets (SOL, BTC, ETH, BONK, WIF, JUP) × 4 rarities, Token-2022 NFTs with onchain metadata and art                     |
| Lobby       | Onboarding, nearest-ER selection by measured latency, open, invite and house-bot matches, stakes                         |
| Match       | One column around the Phaser arena (cards, live chart, timer, events, results), the move rail under it, automatic reveal |
| Proof       | Its own page per match: explorer links for the transactions you sent from it, on Solana and the ER, with latency         |
| Profile     | Your record, every match you played and the collection: each card with art, leverage, serial and origin                  |
| Leaderboard | All profiles by rating, from the program's accounts                                                                      |
| House bot   | Always-on opponent on the team's VM ([ADR 0012](adr/0012-house-bot-opponent-service.md))                                 |

## Principles

- **Outcomes are decided onchain.** The client renders and proposes. The program checks
  ownership, deadlines, commitments, prices and scores, and stays fair against a
  modified client.
- **Randomness is verifiable.** Market events and reward rolls come only from MagicBlock
  VRF, through an authenticated callback.
- **Value settles on Solana.** Stakes sit in a program vault on Solana, cards are
  Solana NFTs, and the ER holds only the live match.
- **No unnecessary infrastructure.** There is no backend the game depends on and no
  database. The house bot is an ordinary player.

## Glossary

| Term                  | Meaning                                                                        |
| --------------------- | ------------------------------------------------------------------------------ |
| Base layer            | Solana devnet: ownership, stakes, settlement, rewards                          |
| ER (Ephemeral Rollup) | MagicBlock execution venue for a delegated match; gasless, sub-second writes   |
| Delegation            | Handing the match account to an ER; `finish_match` commits it back             |
| VRF                   | Verifiable random function; its result arrives in a callback transaction       |
| Session key           | Per-match key in the browser that can only commit, reveal and request the seed |
| Loadout               | The three owned cards a player locks in for one match                          |
| Price window          | The seconds between the price snapshot and the reveal                          |
