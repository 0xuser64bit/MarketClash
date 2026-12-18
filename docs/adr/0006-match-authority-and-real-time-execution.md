# 0006. Match authority and real-time execution

- Status: Accepted (validated on devnet, see Validation)
- Date: 2026-12-18

## Context

Matches are 1v1, short and interactive. Product direction names MagicBlock Ephemeral
Rollups for real-time play, VRF for random events and session keys to avoid a wallet prompt
per action. The browser is untrusted. A backend service would add hosting, secrets and an
operational burden that a solo engineer should only accept for a proven need.

MagicBlock facts (from the official skill and live devnet checks, 2026-12-18):

- Delegated accounts run under their original program on the ER, so delegation is not an
  authorization boundary. Without the fee-vault path a delegation allows 10 commits.
  Accounts above 10,240 bytes cannot be committed.
- VRF results arrive in a separate callback signed by the VRF program's scoped identity
  for the callback program. The ephemeral queue `5hBR571x…` serves ER requests.
- ER transaction fees are zero. Delegation deposits about 0.003 SOL.
- The MagicBlock pricing oracle (`PriCems5tHihc6UDXDjzjeawomAwBduWMGAi8ZUjppd`) keeps
  Pyth Lazer feeds fresh (sub-second) on every devnet ER, `devnet-as`, `devnet-eu`,
  `devnet-us` and `devnet-tee`. The base-layer copies are stale (owned by the Delegation
  Program). The ER clock matched wall-clock time.

## Decision

1. **The program is the referee.** Every rule runs in `market_clash` instructions; the
   client sends intents and renders state. There is no authority server.
2. **Lifecycle.**

   | Where      | Steps                                                                                                                                                                                    |
   | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
   | Base layer | `create_match` and `join_match` verify loadouts and escrow stakes. The joiner's transaction also runs `delegate_match` to the creator's chosen validator, from an allowlist in `Config`. |
   | ER         | `request_seed` (VRF) → three commit-reveal rounds → `finish_match`. `finish_match` commits and undelegates once, so a match uses one of its 10 commits.                                  |
   | Base layer | `settle_match` pays the pot and updates ratings; `claim_reward` mints the winner's card.                                                                                                 |

3. **Hidden moves use commit-reveal on the public ER.** A move is
   `sha256(match ‖ round ‖ seat ‖ card ‖ direction ‖ salt)`. A Private ER (TEE) would add a
   hardware trust assumption and a second SDK path for a problem that commit-reveal
   already solves for simultaneous moves. Not revealing scores a forfeit (−$500), which is
   worse than any stop-loss, so withholding never pays.
4. **Prices come from the MagicBlock oracle on the ER.** The program checks each feed's
   address (its oracle PDA), owner, discriminator, `feed_id`, `posted_slot`, sign and age
   (≤ 10 s). An unreadable price scores flat. The window opens with the second commit's
   snapshot, and the first call after it closes takes the closing snapshot. A close later
   than 10 s after `window_end` scores the round flat, so stalling never helps a losing
   side.
5. **Timers.** Deadlines live in match state. `advance` is a permissionless crank that
   either client, or the house bot, calls to apply forfeits and close windows. Hydra
   cranks are not needed at this cadence.
6. **Recovery.**
   - Randomness that never arrives: the match is voidable 120 s after the join (which
     delegates it).
   - A match that cannot advance (a feed account missing or substituted): voidable 300 s
     after its deadline. Stale or invalid prices never block a match; they score flat.
   - A match joined but never delegated: voidable on the base layer.
   - Voided matches refund both stakes and change no ratings.
   - Known gap: if an ER validator disappears while a match is delegated, recovery needs
     the Delegation Program's rollback path, which is not wired yet.
7. **Session keys are per-match keys stored in the match**, not `SessionTokenV2`.
   - Each seat registers a fresh browser-generated key at create/join. It can act only
     for that seat, in that match, through `request_seed`, `commit_move` and
     `reveal_move`.
   - The wallet can rotate it (`rotate_session_key`).
   - Funds, rewards, delegation and cancellation stay wallet-only.
   - This needs no extra program or SDK, scopes authority exactly, and expires with the
     match.
8. **Matchmaking is onchain.**
   - Open matches are program accounts with status `Open`. Clients list them with
     `getProgramAccounts` filters.
   - Invites name a wallet.

## Consequences

- No server is needed for fairness; the bot is a convenience, not an authority.
- Each match costs a delegation deposit (refunded at undelegation) and one commit.
- The commit-reveal UX needs the client to keep a salt until it reveals. The client keeps
  it in memory and `localStorage`, and the session key can be rotated from another device.
- Revisit PER if moves ever need to stay secret after a round, and the validator-loss
  rollback before mainnet.

## Validation

`anchor run e2e --provider.cluster devnet` (`scripts/e2e-devnet.ts`) played a 0.01 SOL match
between two fresh wallets on the deployed SBPF v3 program on 2026-12-18 (match
`GXB7MNu4CWRCUPvyfkFPCnuXQLbaShgSuhFsVbZ6sK6j`, devnet-us ER):

- Join and delegation landed in one Solana transaction. The match was readable on the ER
  about 1.1 s later.
- The VRF callback arrived 0.6 s after `request_seed`, on the ephemeral queue, accepted
  through the scoped identity.
- Three commit-reveal rounds read live oracle prices. Commit-and-undelegate returned the
  match to Solana in 0.7 s. Settlement paid the pot, moved ratings by 16 and minted the
  reward card.
- Session keys with zero lamports signed every ER transaction, so players never fund them.
