# Market Clash

A competitive, multiplayer collectible card game on Solana: 1v1 matches with three-card
loadouts of owned cards, real-time play on MagicBlock Ephemeral Rollups, verifiable
randomness, and onchain rewards.

> **Status:** the onchain program (cards, matches, settlement, rewards) is live on devnet,
> see [onchain](docs/onchain.md); the web client is in progress. See
> [product context](docs/product.md).

## Stack

Next.js 16 + React 19 + TypeScript 6 · Phaser 4 · Anchor 1.2 (Rust) · MagicBlock
(Ephemeral Rollups, VRF, session keys, planned) · pnpm · Vitest · LiteSVM

## Quick start

```bash
pnpm install
pnpm dev          # http://localhost:3000
pnpm check        # format, lint, types, tests, skill lock
pnpm anchor:check # program fmt, clippy, build, tests (needs Rust, Solana CLI, Anchor)
```

Full setup: [docs/development.md](docs/development.md).

## Documentation

| Document                                       | Read it when                                  |
| ---------------------------------------------- | --------------------------------------------- |
| [Architecture](docs/architecture.md)           | Changing anything that crosses a directory    |
| [Product context](docs/product.md)             | Planning a feature                            |
| [Integration boundaries](docs/integrations.md) | Touching Solana, MagicBlock, wallets or keys  |
| [Onchain program](docs/onchain.md)             | Working in `anchor/`                          |
| [Development](docs/development.md)             | Setting up, running commands, troubleshooting |
| [AI environment](docs/ai-environment.md)       | Working with Claude Code, skills, hooks       |
| [Decisions (ADRs)](docs/adr/README.md)         | Wondering why something is the way it is      |
