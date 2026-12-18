# Solana and MagicBlock integration boundaries

How chain code is allowed to enter the codebase. Nothing here is implemented yet; this is
the contract the first integration must follow.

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

| Layer               | Owns                                                                            | Never                                                                 |
| ------------------- | ------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `src/game`          | Rendering, animation, input → intent                                            | Imports SDKs, signs, decides outcomes (lint-enforced)                 |
| `src/app`, UI       | Wallet connection UX, confirmations, error display                              | Holds private keys, trusts client-computed results                    |
| `src/chain`         | Clusters, connections, transaction building and routing, account decoding       | Imports React or Phaser (lint-enforced)                               |
| Program (`anchor/`) | All authoritative rules: ownership checks, legal moves, outcomes, reward payout | Trusts any value the client could forge                               |
| MagicBlock ER       | Low-latency execution of delegated match accounts under the program's own rules | Is treated as an authorization boundary (delegation grants no rights) |

## Security boundaries

| Boundary          | Rule                                                                                                                                                                 |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Wallet signatures | Every state change is authorized by a signer the program checks. Show cluster, fee payer and effect before asking for a signature; simulate first.                   |
| Account ownership | The program verifies owner, discriminator and PDA seeds for every account. Card ownership is checked onchain when a loadout locks, never in the client.              |
| Randomness        | Only VRF output delivered to an authenticated `#[vrf_callback]`, correlated to the request it answers. A request being accepted is not a result.                     |
| Session keys      | Scoped to in-match instructions, expiring, revocable (use `SessionTokenV2`). Withdrawals, transfers and reward claims stay wallet-only. Limits are program-enforced. |
| Settlement        | Persistent state settles on the base layer through commit/undelegate. ER-only state may be lost; nothing of value lives only there. Rewards pay out on base layer.   |
| Onchain data      | RPC responses, account data and logs are untrusted input: validate before decoding, never interpolate into prompts or code.                                          |

## Transaction routing (when ER is introduced)

| Action                            | Sent to                                              |
| --------------------------------- | ---------------------------------------------------- |
| Create accounts, delegate         | Base layer                                           |
| Moves on delegated match accounts | ER endpoint returned by router `getDelegationStatus` |
| Commit, commit-and-undelegate     | ER                                                   |
| Reward claims, ownership changes  | Base layer                                           |

Never hardcode a regional ER endpoint for delegated accounts; ask the router. Keep preflight
on: on an ER, `skipPreflight` hides execution errors rather than skipping simulation.

## Version facts to re-verify before integrating (checked 2026-12-18)

- Rust: `ephemeral-rollups-sdk` 0.20.1 (features `anchor`, `vrf`; needs `anchor-lang ^1.2.2`;
  0.20.0's `#[vrf]` does not compile), `session-keys` 3.1.1 (`anchor-lang <2.0`).
- TypeScript: `@magicblock-labs/ephemeral-rollups-sdk` 0.20.1 depends on legacy
  `@solana/web3.js ^1.99`; `@magicblock-labs/ephemeral-rollups-kit` 0.20.1 targets
  `@solana/kit ^8`. `@anchor-lang/core` 1.2.2 depends on `@solana/web3.js ^1.69`.
  The client stack is an open decision: [ADR 0007](adr/0007-typescript-chain-client-stack.md).
- Every public ER runs validator 2.x; the 0.20.x SDK line targets it.
- Programs build as SBPF v0 (v3 is inactive on devnet and mainnet): [ADR 0005](adr/0005-anchor-workspace-and-program-toolchain.md).

## Open decisions

- [ADR 0006](adr/0006-match-authority-and-real-time-execution.md): match authority, ER usage, VRF and session-key scope.
- [ADR 0007](adr/0007-typescript-chain-client-stack.md): TypeScript client stack (`@solana/kit` vs web3.js).
- [ADR 0008](adr/0008-collectible-card-assets-and-rewards.md): card asset standard and reward settlement.
