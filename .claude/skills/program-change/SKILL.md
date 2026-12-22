---
name: program-change
description: "Workflow for adding or changing an instruction, account, event or error in the market_clash Anchor program, test-first with LiteSVM and a security review. Use for any change under anchor/."
argument-hint: "<instruction or change>"
---

# Program change

Change: $ARGUMENTS

1. **Confirm it is in scope.** Gameplay, card, matchmaking and reward instructions need the
   user to ask for that feature. Check the open ADRs it touches: 0006 for match authority
   and ER, 0008 for assets and rewards. If an ADR is still open, resolve it first with
   `/new-adr`.
2. **Load knowledge.**
   - Always the `solana-dev` skill: `references/programs/anchor.md`,
     `references/testing.md` and `references/security.md`.
   - The `magicblock` skill for delegation, VRF or session keys.
   - The version facts in `docs/architecture.md` and the toolchain notes in
     `docs/onchain.md`.
3. **Design the accounts first.**
   - PDA seeds and bumps, space via `InitSpace`, owner, signer and payer.
   - Who may close each account, and where its rent goes.
   - Delegated accounts must stay at or under 10,240 bytes to be committable.
4. **Write the tests first** in `anchor/programs/market-clash/tests/`, using the LiteSVM
   setup in `test_program.rs`. Cover:
   - the happy path
   - a wrong signer
   - a substituted account (wrong owner, PDA or alias)
   - replay or double use
   - arithmetic bounds

   Run `make -C anchor test` and watch them fail.

5. **Implement.**
   - `#[derive(Accounts)]` constraints (`Signer`, `has_one`, `seeds`/`bump`), checked
     arithmetic, `#[error_code]` errors, and no `unwrap` or `expect` in program code.
   - Keep handlers small, with logic in plain functions you can test.
6. **Check:** `make -C anchor check` runs fmt, clippy with `-D warnings`, the SBPF v0 build
   and the tests. Never run bare `anchor build`: it builds v3, which clusters reject.
7. **Review.** Run the `onchain-security-reviewer` subagent on the staged diff and fix its
   findings.
8. **Docs.** Update `docs/onchain.md`: instructions, accounts, and what is intentionally
   missing. Record any boundary or trust change in an ADR.
9. Commit with `/commit-step`, scope `anchor`.
