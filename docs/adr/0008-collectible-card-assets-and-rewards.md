# 0008. Collectible card assets and reward settlement

- Status: **Open**
- Date: 2026-12-18

## Context

Players bring owned collectible cards into matches and win onchain collectible rewards.
The asset standard determines how ownership is verified in the program, how cards appear in
wallets and marketplaces, and what minting and rewards cost.

## Questions to resolve

- Asset standard for cards (candidates to evaluate with current docs: Metaplex Core,
  Token-2022 with metadata extensions, compressed assets). Criteria: onchain ownership
  checks from an Anchor program, wallet display, cost per mint, transfer rules, tooling.
- Do cards need to be locked (frozen or escrowed) while used in a match?
- Reward form and authority: who mints rewards, under which program-controlled authority,
  and how double-claims are prevented.
- Demo collection: devnet-only demo cards versus the production collection.

## Constraint already fixed

Rewards and ownership changes settle on the Solana base layer, authorized by program
checks (see `docs/integrations.md`), never inside an ER alone.
