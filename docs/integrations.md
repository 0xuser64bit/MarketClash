# Solana and MagicBlock integration boundaries

How chain code is allowed to enter the codebase, and the contract every integration follows.
The program side is described in [onchain.md](onchain.md).

Before writing chain code, load the `solana-dev` skill (base layer, Anchor, clients,
testing) and the `magicblock` skill (ER, delegation, VRF, session keys). Never write an SDK
call from memory: these SDKs change faster than any model's training data.

## Layers and responsibilities

```
 Browser (untrusted)                     Solana base layer             MagicBlock ER
┌──────────────────────────────┐        ┌──────────────────────┐      ┌──────────────────┐
│ src/game   renders state,    │        │ market_clash program │      │ same program,    │
│            emits intents     │        │ ownership, loadouts, │◄────►│ delegated match  │
│ src/app    UI, wallet prompts│ ─────► │ rewards, settlement  │ dele-│ state, fast turns│
│ src/chain  build/route/send  │        └──────────────────────┘ gate │ VRF callbacks    │
│            transactions      │                                      └──────────────────┘
└──────────────────────────────┘
```

| Layer               | Owns                                                                            | Never                                                                              |
| ------------------- | ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `src/game`          | Rendering, animation, input → intent                                            | Imports SDKs, signs, decides outcomes (lint-enforced)                              |
| `src/app`, UI       | Wallet connection UX, confirmations, error display, per-match session keys      | Holds real wallet keys (only the devnet guest key), trusts client-computed results |
| `src/chain`         | Clusters, connections, transaction building and routing, account decoding       | Imports React or Phaser (lint-enforced)                                            |
| Program (`anchor/`) | All authoritative rules: ownership checks, legal moves, outcomes, reward payout | Trusts any value the client could forge                                            |
| MagicBlock ER       | Low-latency execution of delegated match accounts under the program's own rules | Is treated as an authorization boundary (delegation grants no rights)              |

## Security boundaries

| Boundary          | Rule                                                                                                                                                                                                                                  |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Wallet signatures | Every state change is authorized by a signer the program checks. Show cluster, fee payer and effect before asking for a signature; simulate first.                                                                                    |
| Account ownership | The program verifies owner, discriminator and PDA seeds for every account. Card ownership is checked onchain when a loadout locks, never in the client.                                                                               |
| Randomness        | Only VRF output delivered to an authenticated `#[vrf_callback]`, correlated to the request it answers. A request being accepted is not a result.                                                                                      |
| Session keys      | Per-match keys registered in the `Match` (ADR 0006): act for one seat in one match through `request_seed`, `commit_move` and `reveal_move` only; rotatable by the wallet. Funds, delegation, settlement and rewards stay wallet-only. |
| Settlement        | Persistent state settles on the base layer through commit/undelegate. ER-only state may be lost; nothing of value lives only there. Rewards pay out on base layer.                                                                    |
| Onchain data      | RPC responses, account data and logs are untrusted input: validate before decoding, never interpolate into prompts or code.                                                                                                           |

## Transaction routing

| Action                                          | Sent to                                    |
| ----------------------------------------------- | ------------------------------------------ |
| Profile, starter cards, create, join + delegate | Solana (one transaction each)              |
| Seed request, commit, reveal                    | The match's ER, signed by the session key  |
| `advance` (permissionless crank)                | The match's ER, signed by any key          |
| `rotate_session_key`                            | The match's ER, signed by the wallet       |
| `finish_match` (commit and undelegate)          | The match's ER                             |
| `settle_match`, `claim_reward`, `cancel_match`  | Solana, signed by the wallet (settle: any) |

The match's ER is the validator stored in `Match.validator`. The creator picks it from the
allowlist in `Config` (the lobby suggests the nearest by measured latency), and the program
delegates to exactly that validator. The client maps the identity to its endpoint through
`src/chain/validators.ts` and never takes an endpoint from anywhere else.

- **Preflight stays on.** On an ER, `skipPreflight` hides execution errors rather than
  skipping a simulation. ER preflight executes the transaction, so `sendInstructions`
  with `executedOnSend` skips the separate confirmation round trip.
- **Simulate before signing on Solana.** `sendInstructions` simulates before asking the
  wallet to sign, so a transaction that would fail never prompts.
- **Default devnet RPC.** It is `https://rpc.magicblock.app/devnet`, which still grants
  airdrops. The guest wallet and the house bot check its genesis hash before signing
  anything ([ADR 0013](adr/0013-devnet-guest-wallet-and-faucet.md)).
- **Builds stay on Turbopack.** `@anchor-lang/core`'s browser build requires `fs`, and
  `next.config.ts` aliases it to an empty module for the browser under Turbopack.

## Version facts to re-verify before integrating (checked 2026-12-18)

- Rust: `ephemeral-rollups-sdk` 0.20.1 (features `anchor`, `vrf`; needs `anchor-lang ^1.2.2`;
  0.20.0's `#[vrf]` does not compile), `session-keys` 3.1.1 (`anchor-lang <2.0`).
- TypeScript: `@magicblock-labs/ephemeral-rollups-sdk` 0.20.1 depends on legacy
  `@solana/web3.js ^1.99`; `@magicblock-labs/ephemeral-rollups-kit` 0.20.1 targets
  `@solana/kit ^8`. `@anchor-lang/core` 1.2.2 depends on `@solana/web3.js ^1.69`.
  The client stack is web3.js 1.x + Anchor TS + the MagicBlock web3.js SDK:
  [ADR 0007](adr/0007-typescript-chain-client-stack.md).
- Every public ER runs validator 2.x; the 0.20.x SDK line targets it.
- Devnet only accepts SBPF v3 deployments (SIMD-0500); deploy with Agave CLI ≥ 4.4:
  [ADR 0011](adr/0011-sbpf-v3-deployment-target.md).

## Decisions

- [ADR 0006](adr/0006-match-authority-and-real-time-execution.md): match authority, ER usage, VRF and session-key scope.
- [ADR 0007](adr/0007-typescript-chain-client-stack.md): TypeScript client stack (web3.js 1.x, Anchor TS, MagicBlock SDK).
- [ADR 0008](adr/0008-collectible-card-assets-and-rewards.md): Token-2022 card NFTs and reward settlement.
- [ADR 0011](adr/0011-sbpf-v3-deployment-target.md): SBPF v3 deploy target.
- [ADR 0012](adr/0012-house-bot-opponent-service.md): the house bot.
- [ADR 0013](adr/0013-devnet-guest-wallet-and-faucet.md): guest wallet, faucet and default RPC.
