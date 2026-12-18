# 0007. TypeScript chain client stack

- Status: Accepted
- Date: 2026-12-18

## Context

The app needs a Solana client, wallet connection, a typed client for `market_clash` and the
MagicBlock SDK. The two official skills disagree (both checked 2026-12-18):

- **Solana Foundation `solana-dev`:** new work uses `@solana/kit` 8 plugin clients, Codama
  clients generated from the Anchor IDL, `@solana/kit-plugin-wallet` + `@solana/react` for
  wallets. Not `@solana/wallet-adapter-*`, not `@solana/web3-compat`. `@solana/web3.js`
  v3 (npm `latest`, 3.2.1) is a migration target for v1 code, not a default.
- **MagicBlock skill:** `@magicblock-labs/ephemeral-rollups-kit` (kit ^8) is not a drop-in
  replacement for the web3.js SDK; as of 2026-11-13 fixes for escrow PDA top-ups,
  private-transfer layout and router writable-account lists were unreleased. It advises the
  web3.js (v1) package for codebases using Anchor's TS client, which itself
  (`@anchor-lang/core` 1.2.2) depends on `@solana/web3.js ^1.69`.
- npm on 2026-12-18: `@magicblock-labs/ephemeral-rollups-sdk` 0.20.1 and
  `@solana/wallet-adapter-react` 0.15.40 both peer on `@solana/web3.js ^1.99.0`.

## Options

| Option | Stack                                                                         | For                                                                                  | Against                                                        |
| ------ | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | -------------------------------------------------------------- |
| A      | `@solana/kit` 8 + Codama client + `ephemeral-rollups-kit` + kit wallet plugin | Foundation direction; no Anchor TS dependency; modern types (`bigint`, `Uint8Array`) | Kit MagicBlock SDK maturity; session-key client fit unverified |
| B      | `@solana/web3.js` 1.x + `@anchor-lang/core` + `ephemeral-rollups-sdk`         | MagicBlock's most-trodden path                                                       | Legacy, maintenance-only library; skill says not for new work  |

## Decision

**Option B**, pinned exactly:

| Package                                  | Version | Role                                        |
| ---------------------------------------- | ------- | ------------------------------------------- |
| `@solana/web3.js`                        | 1.99.0  | Connections, transactions, keypairs         |
| `@anchor-lang/core`                      | 1.2.2   | Typed program client from the committed IDL |
| `@magicblock-labs/ephemeral-rollups-sdk` | 0.20.1  | Router, delegation status, VRF queue, magic |
| `@solana/wallet-adapter-react`           | 0.15.40 | Wallet Standard discovery and signing (UI)  |
| `@solana/wallet-adapter-base`            | 0.9.28  | Wallet adapter types and errors             |

Reasons:

- The MagicBlock web3.js SDK has the fixes the kit SDK lacked, and the MagicBlock examples
  this game mirrors (VRF, delegation, commit-undelegate) use it.
- Anchor's TS client resolves PDAs from the IDL and decodes accounts and events with no
  code generation step.
- Session keys are program-level (ADR 0006), so no `gum-sdk` client is needed.
- The deadline is fixed, and Option A's MagicBlock path is unverified.

Containment:

- Every import of these packages lives in `src/chain` (lint-enforced for `src/game` and
  `src/lib`). The UI uses chain adapters, never SDK types directly, except the wallet
  adapter in the wallet provider component.
- The wallet UI is our own modal over Wallet Standard. `@solana/wallet-adapter-react-ui`
  and `-wallets` are not used.

## Consequences

- A later move to kit replaces `src/chain` adapters only.
- `@solana/web3.js` 1.x is maintenance-only: revisit when `ephemeral-rollups-kit`
  ships the fixes above, or before mainnet.
- The IDL (`anchor/target/idl/market_clash.json`) is copied into `src/chain/idl/` on each
  program change. `pnpm idl:sync` does the copy, and a chain-client test fails when the copy and the
  build output differ.
