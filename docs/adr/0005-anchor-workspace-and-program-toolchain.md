# 0005. Anchor workspace and program toolchain

- Status: Accepted; the SBPF arch decision is superseded by [0011](0011-sbpf-v3-deployment-target.md)
- Date: 2026-12-18

## Context

Market Clash needs Solana programs for card ownership, match settlement and MagicBlock
integration. Facts verified on 2026-12-18:

- `anchor-lang` stable is 1.2.2; 2.0 is a release candidate.
- MagicBlock `ephemeral-rollups-sdk` / `ephemeral-vrf-sdk` 0.20.1 require
  `anchor-lang ^1.2.2`; `session-keys` 3.1.1 requires `anchor-lang <2.0`.
- `anchor init` (1.2) generates a LiteSVM Rust test template, Rust 1.89.0 toolchain and
  `litesvm = 0.10.0`. `anchor build` defaults to `--arch v3 --tools-version v1.57`.
- Feature `BUwGLeF3Lxyfv1J1wY8biFHBB2hrk2QhbNftQf3VV3cC` (SBPF v3 deployment and
  execution, SIMD-0178/0179/0189) is **inactive** on devnet and mainnet-beta; SBPF v1 and
  v2 are active on both. LiteSVM 0.10 refuses to load a v3 binary (`InvalidAccountData`).
- LiteSVM 0.13 conflicts with `anchor-lang` 1.2.2 (`solana-system-interface`); 0.14+
  targets the solana 4.x crates, which Anchor only supports behind the opt-in `solana-v4`
  feature.

## Decision

- Anchor **1.2.2** in its own workspace under `anchor/`, isolated from the Node package.
- Start from Anchor's own template, minus the example counter: the program has
  `declare_id!` and an empty `#[program]` module. No invented instructions.
- **Build SBPF v0 with platform tools v1.57**, pinned in `anchor/Makefile`, the single
  source of build flags. v0 is `cargo build-sbf`'s own default and deploys everywhere,
  including programs cloned into MagicBlock ERs.
- **LiteSVM 0.10.0** (template pin) for in-process tests against the compiled binary.
  Smoke tests prove the program loads, is executable and rejects unknown instructions
  through Anchor's dispatcher (`InstructionFallbackNotFound`).
- `Cargo.lock` is committed. `rust-toolchain.toml` pins Rust 1.89.0 for host builds.

## Consequences

- `anchor build` without the Makefile flags produces an undeployable binary; docs and
  scripts route everything through `make -C anchor` / `pnpm anchor:*`.
- Revisit the SBPF arch when v3 activates on mainnet (and MagicBlock ERs support it).
  Revisit LiteSVM and the solana crate line together with Anchor's `solana-v4` feature.
- The local Anchor CLI may lag the pinned version; Anchor warns. CI installs 1.2.2 exactly.
