# 0013. Offer a devnet guest wallet, a one-click faucet and the MagicBlock devnet RPC

- Status: Accepted
- Date: 2026-12-19

## Context

Every match action needs a funded devnet wallet with a profile and three cards. Checked on
2026-12-19:

- `api.devnet.solana.com` refused airdrops with HTTP 410 ("faucet has been closed").
- `https://rpc.magicblock.app/devnet`:
  - granted 1 SOL airdrops;
  - served `getProgramAccounts` with `memcmp` filters (about 1.1 s for this program);
  - returned devnet's genesis hash (`EtWTRABZ…kZBG`) and the same state as the Solana
    Foundation endpoint.
- Most visitors, hackathon judges included, do not have a browser wallet funded on
  devnet. Switching an extension to devnet and finding a faucet that works takes
  minutes.

## Decision

**RPC.** The default devnet RPC (`src/chain/cluster.ts`) is the MagicBlock devnet
endpoint. `NEXT_PUBLIC_SOLANA_RPC_URL` still overrides it. This adds a dependency on a
third party for reads and airdrops. Writes are still checked by the program.

**Faucet.**

- `src/chain/faucet.ts` requests a 1 SOL airdrop and confirms it. It refuses on mainnet,
  and it tells a rate limit apart from an outage.
- The lobby offers it in one click. It calls it before onboarding when the balance is
  below 0.05 SOL.

**Guest wallet.** `src/components/wallet/guest-wallet.ts` is a wallet-adapter wallet
that keeps a throwaway keypair in the browser's `localStorage`.

- It is registered only when the configured cluster is not `mainnet-beta`.
- The adapter itself refuses mainnet, so that rule does not depend on its caller.
- On its first connect it checks the app RPC's genesis hash and refuses anything but
  devnet (or a localnet configuration).
- It is labelled as a devnet guest wallet. The key never leaves the browser.
- Standard wallets (Phantom, Solflare, Backpack) are still discovered through Wallet
  Standard and listed first.

**Onboarding.** Profile plus three starter cards are one transaction, so a new player
signs once.

**House bot.** `NEXT_PUBLIC_HOUSE_BOT` (optional, base58) names the house bot's wallet
(ADR 0012). The lobby offers "Play the house bot" only when it is set.

## Consequences

- A new visitor goes from landing to holding three cards in about four seconds, without
  installing anything.
- The guest key is readable by any script on the page and is only as safe as the browser
  profile. We accept that for valueless devnet SOL, and the cluster checks stop it
  signing anywhere else.
- Airdrops depend on MagicBlock's faucet policy. If it closes, the lobby says so and
  points to faucet.solana.com, and any funded wallet still works.
- Moving to mainnet needs a new ADR: no guest wallet, no faucet, and an RPC we choose
  deliberately.
