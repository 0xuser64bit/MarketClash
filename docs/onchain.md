# Onchain program

The Anchor workspace lives in [`anchor/`](../anchor). It currently contains one
**instruction-less** program, `market_clash`: program identity, build and test
infrastructure only. Decisions: [ADR 0005](adr/0005-anchor-workspace-and-program-toolchain.md).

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

| Command             | What it does                                                    |
| ------------------- | --------------------------------------------------------------- |
| `pnpm anchor:build` | `anchor build` with the pinned SBPF arch and platform tools     |
| `pnpm anchor:test`  | build, then run the LiteSVM tests (`cargo test`)                |
| `pnpm anchor:check` | `cargo fmt --check`, clippy with `-D warnings`, build and tests |

These delegate to `make -C anchor <target>`, which also works without Node.js. Do not
run a bare `anchor build`: it would build SBPF v3, which devnet and mainnet reject (see below).

## Toolchain

| Tool              | Version                                 | Notes                                                                                              |
| ----------------- | --------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Anchor CLI / lang | 1.2.2                                   | Pinned in `Anchor.toml`. With an older CLI, Anchor warns and falls back unless `avm` is installed. |
| Solana CLI        | 3.1.14 (verified locally; pinned in CI) | Anchor 1.2 CI tests 4.1.x; upgrading is a deliberate change.                                       |
| Platform tools    | v1.57                                   | Anchor 1.2's default, pinned in the Makefile.                                                      |
| SBPF arch         | **v0**                                  | v3 (Anchor's default) is inactive on devnet and mainnet-beta.                                      |
| LiteSVM           | 0.10.0                                  | Anchor template pin. 0.13 conflicts with `anchor-lang` 1.2.2; 0.14+ needs solana 4.x crates.       |

Check SBPF feature gates before changing the arch:

```bash
solana feature status -u devnet BUwGLeF3Lxyfv1J1wY8biFHBB2hrk2QhbNftQf3VV3cC
```

## Program identity and keys

- The program ID in `declare_id!` and `Anchor.toml` is a **localnet placeholder**. Its
  keypair lives in `anchor/target/deploy/` (gitignored) on the machine that generated it.
- Before the first devnet deployment, generate the canonical program keypair, store it
  outside the repository (password manager or offline storage), then run
  `anchor keys sync` and commit the updated ID.
- The upgrade authority is a wallet keypair outside the repo. Moving it to a multisig is a
  pre-mainnet requirement.
- Nothing under `anchor/` may contain a keypair in git; `.gitignore` blocks `*keypair*.json`.
- On a fresh clone (and in CI) Anchor generates a new local keypair and warns that it
  differs from `declare_id!`. That is expected for build and test. Deploying requires the
  canonical keypair.

## Testing approach

- **Unit/program tests:** LiteSVM, in-process, against the real compiled `.so`.
- **Integration tests** (Surfpool, MagicBlock's `magicsvm` for ER flows) are added with
  the first instructions that need them.

## What is intentionally missing

No instructions, accounts, PDAs, errors, events, CPI or MagicBlock/VRF/session-key
dependencies. Each arrives with the feature that needs it.
