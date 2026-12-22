# 0008. Collectible card assets and reward settlement

- Status: Accepted
- Date: 2026-12-18

## Context

Players bring owned collectible cards into matches and win onchain collectible rewards.
The asset standard determines how ownership is verified in the program, how cards appear in
wallets and marketplaces, and what minting and rewards cost.

Constraint already fixed: rewards and ownership changes settle on the Solana base layer,
authorized by program checks (see `docs/architecture.md`), never inside an ER alone.

Facts (2026-12-18): `anchor-spl` 1.2.2 supports Token-2022 with the metadata-pointer and
token-metadata extensions through CPI (`token_metadata_initialize`), and LiteSVM 0.10 ships
Token-2022 10.0.0. Metaplex Core would add another program dependency and SDK, and
compressed assets need an indexer to prove ownership, which the program cannot do onchain.

## Decision

- **Card = Token-2022 NFT + `Card` PDA.**
  - The mint has decimals 0, supply 1 and no freeze authority.
  - It carries its own metadata (metadata pointer to itself): name `"SOL Legendary #42"`,
    symbol `MCLASH`, URI `{config.metadata_base_uri}/{asset}-{rarity}.json`.
  - The mint authority is the program PDA `["mint_authority"]`, revoked after the one token
    is minted.
  - The `Card` PDA `["card", mint]` binds the mint to a template (asset, rarity), serial and
    origin that the program trusts.
  - Wallets and explorers show the card from the mint alone.
- **Templates.**
  - Six assets (SOL, BTC, ETH, BONK, WIF, JUP), one per oracle feed.
  - Four rarities:

    | Rarity    | Leverage | Stop-loss |
    | --------- | -------- | --------- |
    | Common    | 20x      | $400      |
    | Rare      | 30x      | $350      |
    | Epic      | 40x      | $300      |
    | Legendary | 50x      | $250      |

- **Starter pack.** Each profile can claim SOL, BTC and ETH Commons once (a bitmask in
  `Profile`). The player pays rent.
- **Rewards.**
  - The winner's wallet mints one card per match through `claim_reward`. The match's
    `reward_claimed` flag prevents a second claim.
  - The template comes from `sha256(vrf_seed ‖ "reward")`, so it is fixed by verifiable
    randomness before the match ends:

    | Rarity    | Chance |
    | --------- | ------ |
    | Common    | 50%    |
    | Rare      | 30%    |
    | Epic      | 15%    |
    | Legendary | 5%     |

  - Only decisive matches in which both seats revealed a move are eligible, so a walkover
    earns nothing.
- **Ownership is checked when the loadout locks in** (create or join): genuine `Card` PDA,
  a Token-2022 account owned by the player holding exactly one token, and three distinct
  mints. The loadout is snapshotted into the match.
- **Metadata JSON and art are served by the web app**, generated per template.
  `metadata_base_uri` is admin-updatable for when the domain changes.
- **Devnet demo collection only.** Cards have no monetary value.

## Consequences

- No extra onchain program or SDK; standard wallets display the cards.
- Cards are not escrowed during a match, so one set can back several concurrent matches,
  and a card can be transferred after locking in. Accepted for the demo; a `locked_in`
  field on `Card` (or an escrow) is the fix before value is attached.
- Self-play reward farming is possible with two wallets at the cost of rent. Acceptable on
  devnet; gate rewards behind staked matches or rate limits before mainnet.
- Changing templates or rarities is a program upgrade plus a metadata update.
