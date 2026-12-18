---
paths:
  - "anchor/**"
  - "src/chain/**"
---

# Solana and MagicBlock rules

- Load `solana-dev` (programs, clients, testing, security) and, for Ephemeral Rollups,
  delegation, VRF or session keys, `magicblock`. Check versions in
  `docs/integrations.md`; never write SDK calls from memory.
- Security boundaries (see `docs/integrations.md`): every state change checks its signer;
  every account's owner, discriminator and PDA seeds are validated; randomness comes only
  from an authenticated VRF callback; session keys never authorize transfers or rewards;
  value settles on the base layer.
- Build only through the Makefile: `make -C anchor build` is the SBPF v3 deploy build
  (devnet rejects v0-v2, ADR 0011); `make -C anchor test` builds v0 for LiteSVM.
  Deploy with an Agave CLI >= 4.4.
- Every instruction ships with LiteSVM tests in `programs/market-clash/tests/`, including
  failure cases (wrong signer, wrong owner, replay). `make -C anchor check` must pass:
  fmt, clippy with `-D warnings`, build, tests.
- Use checked arithmetic and explicit errors (`#[error_code]`), no `unwrap()` in program code.
- Never read, print or commit keypairs (`*keypair*.json`, `id.json`, `anchor/target/deploy`).
  The devnet program ID is fixed (docs/onchain.md); upgrades are signed by the upgrade
  authority, so the program keypair is never needed again.
- Run Solana CLIs with `NO_DNA=1`. Target localnet or devnet; mainnet needs an explicit
  user request and an accepted ADR.
- `src/chain` holds cluster config today. Adding a client library waits on ADR 0007;
  keep SDK types inside `src/chain` adapters.
