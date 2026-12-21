# Architecture Decision Records

An ADR records one significant decision: its context, the choice, and the consequences.
They exist so a future maintainer (human or AI) can see _why_ the codebase looks the way
it does before changing it.

## When to write one

Write an ADR when a change:

- adds, removes or replaces a framework, SDK or toolchain version line;
- moves a boundary between the app, the game runtime and the onchain program;
- changes a trust, signing, randomness or settlement assumption;
- resolves (or reopens) an item marked **Open** below.

Bug fixes, refactors inside one module and dependency patch bumps do not need one.

## Process

1. Copy [`0000-template.md`](0000-template.md) to the next number: `NNNN-short-title.md`.
2. Fill it in with status `Proposed`, then `Accepted` once it is merged.
3. Never rewrite an accepted ADR's decision. Supersede it with a new ADR and set the old
   one's status to `Superseded by NNNN`.
4. Add it to the index below in the same commit.

## Index

| ADR                                                     | Title                                         | Status                                          |
| ------------------------------------------------------- | --------------------------------------------- | ----------------------------------------------- |
| [0001](0001-record-architecture-decisions.md)           | Record architecture decisions                 | Accepted                                        |
| [0002](0002-application-stack-and-repository-layout.md) | Application stack and repository layout       | Accepted                                        |
| [0003](0003-environment-configuration-and-secrets.md)   | Environment configuration and secrets         | Accepted                                        |
| [0004](0004-game-runtime-boundary.md)                   | Phaser game runtime boundary                  | Accepted                                        |
| [0005](0005-anchor-workspace-and-program-toolchain.md)  | Anchor workspace and program toolchain        | Accepted (arch superseded by 0011)              |
| [0006](0006-match-authority-and-real-time-execution.md) | Match authority and real-time execution       | Accepted                                        |
| [0007](0007-typescript-chain-client-stack.md)           | TypeScript chain client stack                 | Accepted                                        |
| [0008](0008-collectible-card-assets-and-rewards.md)     | Collectible card assets and reward settlement | Accepted                                        |
| [0009](0009-third-party-agent-skills.md)                | Third-party agent skills                      | Accepted                                        |
| [0010](0010-claude-code-permissions-and-hooks.md)       | Claude Code permissions and hooks             | Accepted                                        |
| [0011](0011-sbpf-v3-deployment-target.md)               | Deploy SBPF v3; test the same source as v0    | Accepted                                        |
| [0012](0012-house-bot-opponent-service.md)              | Run a house bot as an always-on opponent      | Accepted (capacity and pool superseded by 0014) |
| [0013](0013-devnet-guest-wallet-and-faucet.md)          | Devnet guest wallet and one-click faucet      | Accepted                                        |
| [0014](0014-house-bot-pool-and-invitation-priority.md)  | House bot pool and invitation priority        | Accepted                                        |
