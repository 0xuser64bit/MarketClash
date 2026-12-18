# 0007. TypeScript chain client stack

- Status: **Open**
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
- Session-key clients (`@magicblock-labs/gum-sdk`) are part of the same question.

## Options

| Option | Stack                                                                         | For                                                                                  | Against                                                        |
| ------ | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | -------------------------------------------------------------- |
| A      | `@solana/kit` 8 + Codama client + `ephemeral-rollups-kit` + kit wallet plugin | Foundation direction; no Anchor TS dependency; modern types (`bigint`, `Uint8Array`) | Kit MagicBlock SDK maturity; session-key client fit unverified |
| B      | `@solana/web3.js` 1.x + `@anchor-lang/core` + `ephemeral-rollups-sdk`         | MagicBlock's most-trodden path                                                       | Legacy, maintenance-only library; skill says not for new work  |

## Leaning

Option A, contained in `src/chain`, **if** the spike in ADR 0006 succeeds with it.

## Decide when

Before the first chain integration. Re-check `ephemeral-rollups-kit` release notes for the
three fixes (PRs #308, #310, #311), confirm the session-key client works with the chosen
stack, then accept this ADR. Either way, SDK types stay inside `src/chain` adapters.
