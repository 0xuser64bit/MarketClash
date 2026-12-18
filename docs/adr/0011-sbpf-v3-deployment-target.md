# 0011. Deploy SBPF v3; test the same source as SBPF v0

- Status: Accepted
- Date: 2026-12-18
- Supersedes: the "Build SBPF v0" decision of [ADR 0005](0005-anchor-workspace-and-program-toolchain.md)

## Context

ADR 0005 chose SBPF v0 because the v3 execution feature was inactive. On 2026-12-18 the
first devnet deployment failed:

- The v0 build failed at `DeployWithMaxDataLen` with `invalid account data for
instruction`. A v2 build failed the same way, while a local Agave 3.1 test validator
  accepted the v0 build.
- Devnet runs Agave 4.5 (`solana cluster-version`). Feature
  `B8JJXCy5amZyWG9r7EnUYLwzXSXTxG7GZ1qZ1qggo83g` (SIMD-0500, "legacy SBPF deployments are
  ending") has been active since slot 528,768,000. With it, the upgradeable loader rejects
  SBPF v0, v1 and v2 ELFs on deploy, upgrade and finalization, though already-deployed
  programs keep running.
- The Solana CLI 3.1.14 cannot parse a v3 ELF, even with `--skip-feature-verify`. The
  official Agave **4.4.2** macOS CLI (`release.anza.xyz`) deployed the v3 build in slot
  534,479,713. Anza publishes no macOS build of 4.5.x.
- LiteSVM 0.10 cannot load v3 binaries (ADR 0005). Newer LiteSVM lines need the solana 4.x
  crates, which Anchor 1.2 supports only behind its opt-in `solana-v4` feature.

## Decision

- `make -C anchor build` produces the **SBPF v3** deploy artifact in `target/deploy/`
  (Anchor's own default, platform tools v1.57).
- `make -C anchor build-test` builds the same source as **SBPF v0** into `target/litesvm/`,
  and the LiteSVM tests embed that binary. `check` runs both builds.
- Deploy and upgrade with Agave CLI ≥ 4.4. The repo-local 3.1.14 CLI stays the default for
  everything else.
- The devnet end-to-end script exercises the deployed v3 binary, covering what the v0
  tests cannot (bytecode-version differences, ER execution).

## Consequences

- Two builds per check (about 10 s each when warm).
- A v3-only behaviour difference would escape LiteSVM. A devnet end-to-end match on the deployed
  binary is the guard.
- Revisit when Anchor's `solana-v4` feature and a v3-capable LiteSVM can replace the split,
  or when CI gains an Agave 4.x toolchain.
