# Product context

Market Clash is a competitive, multiplayer collectible card game on Solana. Players bring
cards they own into short matches, use tactical abilities, and compete for onchain
collectible rewards.

> These are **product boundaries**, not implemented features. Nothing below exists in code
> yet; each item is built as its own feature, on top of the foundation.

## Initial direction

| Area       | Direction                                          | Technical anchor                                                                               |
| ---------- | -------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Format     | 1v1 matches, short sessions                        | Match state per pair of players                                                                |
| Loadouts   | Three cards per player per match                   | Ownership checked when a loadout is locked                                                     |
| Collection | A small set of demo collectible cards              | Asset standard is open ([ADR 0008](adr/0008-collectible-card-assets-and-rewards.md))           |
| Real time  | Turn actions confirm in tens of milliseconds       | MagicBlock Ephemeral Rollups ([ADR 0006](adr/0006-match-authority-and-real-time-execution.md)) |
| Randomness | Verifiable randomness for chance-based game events | MagicBlock VRF, consumed via authenticated callback                                            |
| UX         | No wallet popup per in-match action                | Session keys scoped to match instructions only                                                 |
| Settlement | Ownership and rewards are final on Solana          | Commit/undelegate to base layer; rewards on base layer                                         |

## Principles

- **Ownership is real.** A player can only use cards their wallet owns at loadout time.
- **Outcomes are authoritative onchain.** The client renders and proposes moves; the program
  decides what happened. The game must remain fair against a modified client.
- **Randomness is verifiable.** No `Math.random()` for anything that affects an outcome.
- **Rewards settle on Solana.** Nothing of value exists only in an ER or in a browser.
- **No unnecessary infrastructure.** No backend, database or paid service until a feature
  proves it needs one, and then with an ADR.

## Not decided yet

Matchmaking and lobbies, hidden information (whether hands or loadouts are secret before
reveal), turn timers and forfeits, reward economics, and the card asset standard. Each is
recorded as an open question in the ADRs linked above.

## Glossary

| Term                  | Meaning                                                                        |
| --------------------- | ------------------------------------------------------------------------------ |
| Base layer            | Solana devnet/mainnet: ownership, settlement, recovery                         |
| ER (Ephemeral Rollup) | MagicBlock execution venue for delegated accounts; low-latency writes          |
| Delegation            | Temporarily handing an account to the ER; commit/undelegate returns it to base |
| VRF                   | Verifiable random function; result arrives in a callback transaction           |
| Session key           | Short-lived signer authorized by the wallet for a scoped set of instructions   |
| Loadout               | The three owned cards a player locks in for one match                          |
