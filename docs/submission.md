# Submission: MagicBlock Solana Blitz

Market Clash for the Solana Blitz hackathon, theme "Play the Market: Entertainment
Finance". This page is the source for the submission form, the demo video and the judges'
first two minutes.

## One line

A 1v1 trading card battle on live crypto prices: every card is a leveraged position, every
move is a real-time transaction on a MagicBlock Ephemeral Rollup, and stakes and reward
cards settle on Solana.

## Links

| What         | Where                                                                  |
| ------------ | ---------------------------------------------------------------------- |
| Live game    | https://market-clash-game.vercel.app (Solana devnet)                   |
| Repository   | https://github.com/0xuser64bit/MarketClash                             |
| Program      | `9XvWmQJ3LhWn9N2BPJPSh2XrjPeVRpGSqMBJqzkwQuY4` (devnet)                |
| House bot    | `CYvKy977Fqw2rwNAGYUJkiNeJ3RyAxvTom3xaiNqxr54` (devnet), always online |
| How it plays | [product](product.md)                                                  |

## Why it fits the theme

Trading as a game you can play in two minutes:

- **Entertainment.** Card collecting, rarities, a ladder and a best-of-three duel.
- **Finance.** You read real markets: long or short on SOL, BTC, ETH, BONK, WIF or JUP,
  with leverage, a stop-loss and a take-profit.
- **A skill game, not a casino.**
  - Outcomes come from your calls against real prices.
  - Randomness only adds a verifiable market event per round, and rolls the winner's
    reward card.

## How it uses MagicBlock

| Feature                  | How Market Clash uses it                                                                                 | Code                                                                |
| ------------------------ | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Ephemeral Rollups        | Join and delegate in one transaction; every round's moves run on the ER; `finish_match` commits back     | `anchor/.../instructions/delegation.rs`, `src/chain/lobby.ts`       |
| Validator choice         | Creator picks the ER (US, EU, Asia) from the program's allowlist; the lobby suggests the nearest by ping | `src/chain/validators.ts`, `src/components/lobby/create-match.tsx`  |
| VRF                      | Match seed from the ephemeral VRF queue: three market events and the reward card's rarity                | `anchor/.../instructions/play.rs` (`request_seed`, `seed_callback`) |
| Real-time pricing oracle | The program snapshots Pyth Lazer prices on the ER when both moves are in, and again at reveal            | `anchor/.../game/oracle.rs`, `anchor/.../game/assets.rs`            |
| Session keys (per match) | A match-only key signs commit and reveal: no wallet pop-ups or fees mid-match                            | `rotate_session_key`, `src/chain/session.ts`                        |
| Gasless real-time feel   | Measured from the browser: median about 250 ms per ER transaction, click to confirmed                    | Onchain proof page of every match (**Proof →**)                     |

Fairness:

- Moves are `sha256` commitments, revealed only after the price window.
- Deadlines and forfeits mean nobody can stall.
- The program scores every round; the client only renders.
- The ER grants no authority: delegation hands the account to the program's own rules.

## Judges: two minutes

1. Open the live game and choose **Play**, then **Connect wallet → Guest wallet (devnet)**.
   No extension or faucet is needed.
2. Click **Create profile & claim cards**. One click funds the guest wallet from the
   faucet, then one transaction mints three starter cards.
3. Keep **House bot**, set the price window to **10 seconds** and click **Create match**.
   The always-on house bot joins within seconds.
4. Each round, pick a card, **Long** or **Short**, then **Lock in move**. The reveal and
   the next round happen by themselves.
5. After round 3 the winner can click **Claim reward card** at once: the claim goes out
   the moment the match is back on Solana, and the minted card is revealed in place.
6. The match’s **Proof →** page links the transactions you sent from the match room, on
   Solana and on the ER, with their latency.

Prefer your own wallet? Switch Phantom, Backpack or Solflare to devnet and connect it
instead. The flow is the same.

## Demo video script (about 2.5 minutes)

| Time      | Show                                                       | Say                                                                                                                                               |
| --------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0:00–0:15 | Landing page, card art, live ticker                        | "Market Clash: trade the market as a card battle. Every card is a leveraged position on a real asset."                                            |
| 0:15–0:35 | Play → guest wallet → create profile & claim cards         | "No extension, no faucet hunting: one click gives you devnet SOL and three starter cards, minted onchain."                                        |
| 0:35–0:50 | Create match vs the house bot, ER picker showing "nearest" | "The match is delegated to the nearest MagicBlock Ephemeral Rollup. The house bot joins in seconds."                                              |
| 0:50–1:40 | Round 1: market event, pick card and side, lock in, chart  | "Moves are hidden commitments signed by a session key: no pop-ups, about 250 ms each. Prices come from MagicBlock's oracle, read by the program." |
| 1:40–2:05 | Rounds 2 and 3 quickly, then "You win"                     | "VRF rolled this match's market events. The program scores every round; the client only renders."                                                 |
| 2:05–2:25 | Settled on Solana → Claim reward card → Collection         | "The match commits back to Solana, the pot settles, and the winner mints a card with VRF-rolled rarity."                                          |
| 2:25–2:35 | Onchain proof page, then Leaderboard                       | "My moves and claim are linked, on Solana and on the ER. Ratings and records are written by the program."                                         |

Tips:

- Record at 1280×800 or larger.
- Use the 10 second window so a full match fits in about two minutes.
- Hover the onchain proof links to show the explorer.

## Engineering quality

- Anchor program with LiteSVM tests for every instruction, failure cases included
  (`pnpm anchor:check`), deployed as SBPF v3 (ADR 0011).
- TypeScript client and UI: 240+ unit and component tests, strict lint layering between
  UI, game, chain and bot (`pnpm check`), CI on every push.
- Architecture decisions are recorded in [ADRs](adr/README.md). The client is treated as
  untrusted throughout ([integrations](integrations.md#security-boundaries)).

## Limits, stated plainly

- **Devnet only.** Stakes are devnet SOL with no value. Mainnet would need an audit and a
  new ADR.
- **Guest wallet.** Its key sits in the browser's local storage, so it is for devnet
  only, and it refuses to work anywhere else.
- **House bot.** It plays only free matches, and only one live match per opponent.
