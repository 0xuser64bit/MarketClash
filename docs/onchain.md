# Onchain program

The Anchor workspace lives in [`anchor/`](../anchor) and holds one program, `market_clash`,
deployed on **devnet** at `9XvWmQJ3LhWn9N2BPJPSh2XrjPeVRpGSqMBJqzkwQuY4`. It is the
referee for every match: card ownership, moves, prices, outcomes, payouts and rewards are
decided here, never in the client. Decisions:

- [ADR 0005](adr/0005-anchor-workspace-and-program-toolchain.md): workspace and toolchain
- [ADR 0006](adr/0006-match-authority-and-real-time-execution.md): match authority and ER usage
- [ADR 0008](adr/0008-collectible-card-assets-and-rewards.md): cards and rewards
- [ADR 0011](adr/0011-sbpf-v3-deployment-target.md): SBPF v3 deploys

## Layout

```
anchor/
  Anchor.toml               workspace config; program IDs; pins anchor_version
  Makefile                  the only place build flags live (SBPF arch, platform tools)
  rust-toolchain.toml       host Rust for clippy/tests (1.89.0, Anchor's MSRV)
  programs/market-clash/src/
    lib.rs                  #[ephemeral] #[program]: thin wrappers over instructions/
    constants.rs            seeds, timers, limits (one source of truth for tunables)
    errors.rs               ClashError
    state.rs                Config, Profile, Card, Match + the round state machine
    game/                   pure rules: assets/feeds, card templates, scoring, oracle decoding
    instructions/           admin, cards, lobby, delegation, play, settle
  programs/market-clash/tests/
    common/mod.rs           LiteSVM harness (accounts, instruction builders, fake feeds)
    test_cards.rs           config, profiles, starter NFTs
    test_lobby.rs           create/join/cancel, loadout spoofing, delegation guards
    test_match.rs           VRF callback, commit-reveal rounds, crank, settlement, rewards
```

## Accounts

| Account   | Seeds                              | Holds                                                                      |
| --------- | ---------------------------------- | -------------------------------------------------------------------------- |
| `Config`  | `["config"]`                       | admin, metadata base URI, allowed ER validators, counters                  |
| `Profile` | `["profile", wallet]`              | rating, W/L/D, total PnL, starter-claim bitmask                            |
| `Card`    | `["card", mint]`                   | template (asset, rarity), serial, origin for one Token-2022 NFT            |
| `Match`   | `["match", creator, nonce u64 le]` | players, session keys, loadouts, seed, events, rounds, prices, PnL, result |
| Vault     | `["vault", match]` (system-owned)  | the stake pot, paid out by `settle_match`                                  |
| Mint auth | `["mint_authority"]`               | signs card mints and metadata; revoked on each mint after one token        |

`Match` is about 1 KB, far below the 10,240-byte ER commit limit (a compile-time assert).

## Instructions

| Instruction          | Layer | Signer                | Does                                                                                 |
| -------------------- | ----- | --------------------- | ------------------------------------------------------------------------------------ |
| `initialize_config`  | base  | `ADMIN`               | creates `Config` with the metadata base URI and validator allowlist                  |
| `update_config`      | base  | admin                 | changes the URI and/or allowlist                                                     |
| `create_profile`     | base  | wallet                | creates the wallet's `Profile` (rating 1000)                                         |
| `claim_starter_card` | base  | wallet                | mints starter slot 0–2 (SOL/BTC/ETH Common) once each                                |
| `create_match`       | base  | creator wallet        | locks in a verified 3-card loadout, stake, window, validator, invite and session key |
| `join_match`         | base  | joiner wallet         | same for seat 2, bound to the `match_id` it saw; status → Ready                      |
| `cancel_match`       | base  | creator wallet        | closes an Open match and refunds the stake                                           |
| `delegate_match`     | base  | a player wallet       | delegates a Ready match to its validator (sent in the join transaction)              |
| `request_seed`       | ER    | wallet or session key | asks MagicBlock VRF (ephemeral queue) for the match seed                             |
| `seed_callback`      | ER    | VRF scoped identity   | stores the seed, rolls the three market events, opens round 1                        |
| `commit_move`        | ER    | wallet or session key | stores `sha256(match‖round‖seat‖card‖direction‖salt)`; 2nd commit snapshots prices   |
| `reveal_move`        | ER    | wallet or session key | after the window: verifies the commitment; first reveal snapshots closing prices     |
| `advance`            | any   | anyone                | crank: deadlines, forfeits, window close, VRF timeout and stall voids                |
| `rotate_session_key` | any   | the seat's wallet     | replaces that seat's session key                                                     |
| `finish_match`       | ER    | anyone                | commit-and-undelegate a Finished/Voided match back to Solana                         |
| `settle_match`       | base  | anyone                | pays the pot (winner, or refunds on draw/void), updates profiles and ratings         |
| `claim_reward`       | base  | the winner's wallet   | mints one reward card rolled from the VRF seed (decisive, non-walkover matches only) |

## Match rules

- **Timing.** Each round has three phases:
  1. Commit: 30 s.
  2. Price window: 10–60 s, chosen at creation.
  3. Reveal: 20 s.

  A seat that does not commit or reveal forfeits the round (−$500).

- **Scoring.**
  - A position is $10,000 of margin at the card's leverage, so
    `PnL cents = price move (ppm) × leverage`.
  - The round's market event (from VRF) then applies:
    - Calm: 30%
    - Bull Run: 18%, long gains ×2
    - Bear Raid: 18%, short gains ×2
    - Volatility Storm: 18%, everything ×2
    - Safe Haven: 16%, losses ×½
  - The card's stop-loss caps losses and take-profit caps gains at +$10,000.
- **Prices.**
  - The program reads all six MagicBlock oracle feeds and checks each feed's PDA address,
    owner, discriminator, feed id and age (≤ 10 s). A stale or invalid price scores flat.
  - The window opens at the second commit. A close more than 10 s after `window_end`
    scores the round flat.
- **Result.** The higher total PnL wins, then more rounds won, otherwise a draw. Ratings
  move by `clamp(16 + (loser − winner)/25, 4, 32)` with a floor of 100.
- **Recovery.** A match with no VRF seed is voidable 120 s after the join, and one that
  cannot advance (a feed account missing or substituted) is voidable 300 s after its
  deadline. Voids refund both stakes unrated.

## Commands

| Command             | What it does                                                             |
| ------------------- | ------------------------------------------------------------------------ |
| `pnpm anchor:build` | SBPF **v3** deploy build into `target/deploy/` plus IDL in `target/idl/` |
| `pnpm anchor:test`  | SBPF **v0** build into `target/litesvm/`, then unit + LiteSVM tests      |
| `pnpm anchor:check` | fmt check, clippy `-D warnings`, tests, then the v3 build                |

These delegate to `make -C anchor <target>`. Never run a bare `anchor build` or a
`cargo build-sbf` without the Makefile flags.

## Toolchain

| Tool              | Version                                          | Notes                                                 |
| ----------------- | ------------------------------------------------ | ----------------------------------------------------- |
| Anchor CLI / lang | 1.2.2                                            | Pinned in `Anchor.toml`.                              |
| Solana CLI        | 3.1.14 local; **Agave ≥ 4.4 for deploys**        | 3.1 cannot parse v3 ELFs (ADR 0011).                  |
| Platform tools    | v1.57                                            | Pinned in the Makefile.                               |
| SBPF arch         | **v3** deploy / v0 tests                         | SIMD-0500 rejects v0–v2 deploys on devnet (ADR 0011). |
| LiteSVM           | 0.10.0                                           | Cannot load v3; 0.14+ needs solana 4.x crates.        |
| MagicBlock SDK    | `ephemeral-rollups-sdk` 0.20.1 (`anchor`, `vrf`) |                                                       |
| SPL               | `anchor-spl` 1.2.2 (Token-2022, ATA)             | Card NFTs and metadata (ADR 0008).                    |

## Deploying and upgrading

```bash
make -C anchor build
solana program deploy anchor/target/deploy/market_clash.so -u https://rpc.magicblock.app/devnet --use-rpc
```

Run the second command with an Agave ≥ 4.4 `solana` binary. In our deploys the public
devnet RPC dropped many buffer writes; MagicBlock's devnet RPC with `--use-rpc` did not.

## Program identity and keys

- The program was deployed with the keypair Anchor generated in `anchor/target/deploy/`
  (gitignored). It is not needed again: upgrades are signed by the upgrade authority, the
  deployer wallet `8ttfqCTZ…k83d`, which is also the hard-coded `ADMIN`. Moving the
  upgrade authority to a multisig is a pre-mainnet requirement.
- Nothing under `anchor/` may contain a keypair in git; `.gitignore` blocks `*keypair*.json`.

## Testing approach

- **Unit tests** (`cargo test --lib`): scoring, card templates, oracle decoding, the round
  state machine.
- **LiteSVM tests** run against the compiled (v0) program. Every instruction has happy
  paths and failure cases: wrong signer, wrong owner, forged cards and feeds, replays,
  spoofed VRF identity, deadlines, payout-account tricks.
  - Signature verification is off, so the tests can act as `ADMIN` and the VRF identity.
  - The ER's delegation and VRF request are simulated by writing the state they produce.
- **Devnet end-to-end**: `cd anchor && anchor run e2e --provider.cluster devnet` plays a
  staked match between two fresh wallets against the deployed v3 program. It covers what
  LiteSVM cannot: real delegation, VRF, oracle feeds and commit-and-undelegate. It funds
  the players from the Anchor.toml wallet and sweeps their balances back afterwards.
