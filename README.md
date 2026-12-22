# Market Clash

**Trade the market as a card battle.** Market Clash is a competitive 1v1 collectible card
game on Solana. Every card is a leveraged position on a real asset. Each round you play
one, call long or short on live oracle prices, and out-earn your opponent. Matches run in
real time on MagicBlock Ephemeral Rollups, randomness comes from MagicBlock VRF, and
stakes and reward cards settle on Solana.

**Play now:** [market-clash-game.vercel.app](https://market-clash-game.vercel.app)
(devnet; the built-in guest wallet and faucet get you playing in seconds, and the house
bot is always there to play)

## Why it is different

- **Real time, fully onchain.** Every move is a transaction on a MagicBlock Ephemeral
  Rollup. They are gasless, confirm in a few hundred milliseconds, and need no wallet
  pop-ups thanks to per-match session keys. The program, not the client, scores every
  round.
- **Live market data.** The program reads MagicBlock's real-time price oracle (Pyth Lazer)
  on the ER to snapshot each round's prices.
- **Fair by construction.**
  - Moves are hash commitments, revealed only after the price window closes.
  - Market events and reward rarity come from VRF, through an authenticated callback.
  - Deadlines and forfeits mean nobody can stall.
- **Assets you own.** Cards are Token-2022 NFTs with onchain metadata. Stakes are held in
  a program vault, and winners mint new cards.

## Onchain

| What               | Where                                                                                                                                             |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Program (devnet)   | [`9XvWmQJ3LhWn9N2BPJPSh2XrjPeVRpGSqMBJqzkwQuY4`](https://explorer.solana.com/address/9XvWmQJ3LhWn9N2BPJPSh2XrjPeVRpGSqMBJqzkwQuY4?cluster=devnet) |
| Ephemeral Rollups  | MagicBlock devnet validators in the US, EU and Asia; the lobby picks the nearest                                                                  |
| House bot (devnet) | [`CYvKy977Fqw2rwNAGYUJkiNeJ3RyAxvTom3xaiNqxr54`](https://explorer.solana.com/address/CYvKy977Fqw2rwNAGYUJkiNeJ3RyAxvTom3xaiNqxr54?cluster=devnet) |

Every match has an **Onchain proof** page. It links the match on Solana and
on the ER, and each transaction you sent from the match room with its measured latency.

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

| Document                                       | Read it when                                   |
| ---------------------------------------------- | ---------------------------------------------- |
| [Product](docs/product.md)                     | You want to know how the game plays            |
| [Submission](docs/submission.md)               | You are judging or demoing the hackathon entry |
| [Architecture](docs/architecture.md)           | Changing anything that crosses a directory     |
| [Design](docs/design.md)                       | Changing how any screen looks or reads         |
| [Onchain program](docs/onchain.md)             | Working in `anchor/`                           |
| [Integration boundaries](docs/integrations.md) | Touching Solana, MagicBlock, wallets or keys   |
| [Operations](docs/operations.md)               | Deploying the web app or the house bot         |
| [Development](docs/development.md)             | Setting up, running commands, troubleshooting  |
| [AI environment](docs/ai-environment.md)       | Working with Claude Code, skills, hooks        |
| [Decisions (ADRs)](docs/adr/README.md)         | Wondering why something is the way it is       |
