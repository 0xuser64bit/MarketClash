# 0006. Match authority and real-time execution

- Status: **Open**
- Date: 2026-12-18

## Context

Matches are 1v1, short and interactive. Product direction names MagicBlock Ephemeral
Rollups for real-time play, VRF for random events and session keys to avoid a wallet prompt
per action. The browser is untrusted. A backend service would add hosting, secrets and an
operational burden that a solo engineer should only accept for a proven need.

MagicBlock facts (from the official skill, checked 2026-12-14/18): delegated accounts run
under their original program on the ER, so delegation is not an authorization boundary;
without the fee-vault path a delegation allows 10 commits before commits fail; accounts
above 10,240 bytes cannot be committed; VRF results arrive in a separate, authenticated
callback; session tokens carry no application limits of their own.

## Direction (proposed, not accepted)

1. **The program is the referee.** Match rules execute in `market_clash` instructions. The
   client sends intents and renders resulting state. No off-chain authority server.
2. **Match state is delegated to an ER for the duration of a match** and settled with
   commit-and-undelegate at the end. Ownership, loadout locking and rewards stay on base.
3. **VRF** for chance-based events only, with request/callback correlation stored in match
   state and a defined timeout path if the callback never arrives.
4. **Session keys** (`SessionTokenV2`) scoped to in-match instructions and the match's lifetime.

## Questions to resolve before accepting

- Hidden information: are loadouts or hands secret until reveal? If yes: commit-reveal, or
  a Private ER (TEE), with its added trust assumption.
- Matchmaking without a backend: onchain lobby account, invite links, or a minimal service?
- Turn timers and forfeits: who triggers a timeout (opponent instruction, Hydra crank)?
- Commit cadence: per turn, checkpoint or terminal only, given the 10-commit cap and fees.
- Recovery: what happens to a match if the ER or a player disappears mid-match?
- Fee payer: does each player pay, or is a delegated payer sponsored?

## Validation required before acceptance

A devnet spike: delegate a match PDA, run instructions on the router-selected ER, request
and receive one VRF callback, act through a session key, and commit-and-undelegate, all
with tests (LiteSVM for program logic; `magicsvm` or devnet for ER behaviour).
