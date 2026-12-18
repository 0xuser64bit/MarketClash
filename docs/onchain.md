# Onchain program

The Anchor workspace lives in [`anchor/`](../anchor). It currently contains one
**instruction-less** program, `market_clash`, deployed on **devnet** at
`9XvWmQJ3LhWn9N2BPJPSh2XrjPeVRpGSqMBJqzkwQuY4`: program identity, build and test
infrastructure only. Decisions: [ADR 0005](adr/0005-anchor-workspace-and-program-toolchain.md),
[ADR 0011](adr/0011-sbpf-v3-deployment-target.md).

## Layout

```
anchor/
  Anchor.toml               workspace config; pins anchor_version
  Makefile                  the only place build flags live (SBPF arch, platform tools)
  rust-toolchain.toml       host Rust for clippy/tests (1.89.0, Anchor's MSRV)
  Cargo.toml, Cargo.lock    Cargo workspace; the lockfile is committed
  programs/market-clash/
    src/lib.rs              declare_id! + empty #[program] module
    tests/test_program.rs   LiteSVM tests against the compiled .so
```

## Commands

| Command             | What it does                                                             |
| ------------------- | ------------------------------------------------------------------------ |
| `pnpm anchor:build` | SBPF **v3** deploy build into `target/deploy/` plus IDL in `target/idl/` |
| `pnpm anchor:test`  | SBPF **v0** build into `target/litesvm/`, then unit + LiteSVM tests      |
| `pnpm anchor:check` | fmt check, clippy `-D warnings`, tests, then the v3 build                |

These delegate to `make -C anchor <target>`. Never run a bare `anchor build` or a
`cargo build-sbf` without the Makefile flags.

## Toolchain

| Tool              | Version                                   | Notes                                                 |
| ----------------- | ----------------------------------------- | ----------------------------------------------------- |
| Anchor CLI / lang | 1.2.2                                     | Pinned in `Anchor.toml`.                              |
| Solana CLI        | 3.1.14 local; **Agave ≥ 4.4 for deploys** | 3.1 cannot parse v3 ELFs (ADR 0011).                  |
| Platform tools    | v1.57                                     | Pinned in the Makefile.                               |
| SBPF arch         | **v3** deploy / v0 tests                  | SIMD-0500 rejects v0–v2 deploys on devnet (ADR 0011). |
| LiteSVM           | 0.10.0                                    | Cannot load v3; 0.14+ needs solana 4.x crates.        |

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

- **Unit/program tests:** LiteSVM, in-process, against the program source compiled as SBPF v0
  (ADR 0011).
- **Integration tests** (Surfpool, MagicBlock's `magicsvm` for ER flows) are added with
  the first instructions that need them.

## What is intentionally missing

No instructions, accounts, PDAs, errors, events, CPI or MagicBlock/VRF/session-key
dependencies. Each arrives with the feature that needs it.
