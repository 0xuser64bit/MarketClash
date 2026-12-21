# Operations

What runs where in production, and how to ship and check each piece. Everything is on
Solana **devnet**.

| Piece     | Where                                                       | Ships by                                                              |
| --------- | ----------------------------------------------------------- | --------------------------------------------------------------------- |
| Web app   | Vercel project `market-clash`: market-clash-game.vercel.app | `vercel deploy --prod` (Vercel CLI)                                   |
| Program   | devnet `9XvWmQJ3LhWn9N2BPJPSh2XrjPeVRpGSqMBJqzkwQuY4`       | Agave CLI ≥ 4.4 ([onchain](onchain.md))                               |
| House bot | Oracle Cloud VM, Docker container `market-clash-house-bot`  | `docker compose` ([ADR 0012](adr/0012-house-bot-opponent-service.md)) |
| Card art  | `public/cards/` on the web app (URIs in onchain metadata)   | `pnpm cards:generate`, then a web deploy                              |

## Web app (Vercel)

Production environment variables (Vercel project settings, or `vercel env add`):

| Variable                     | Value                                                                                                |
| ---------------------------- | ---------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SOLANA_CLUSTER` | `devnet` (the default)                                                                               |
| `NEXT_PUBLIC_HOUSE_BOT`      | the house bot's address, `CYvKy977Fqw2rwNAGYUJkiNeJ3RyAxvTom3xaiNqxr54`                              |
| `NEXT_PUBLIC_HOUSE_BOTS`     | optional comma-separated extra bot addresses; house matches pick one at random across the pool       |
| `NEXT_PUBLIC_SOLANA_RPC_URL` | unset, so the MagicBlock devnet RPC is used ([ADR 0013](adr/0013-devnet-guest-wallet-and-faucet.md)) |

Deploy from a clean checkout of `main` after `pnpm check` and `pnpm build` pass:

```bash
vercel deploy --prod
```

Then check that `/`, `/play`, `/leaderboard` and `/profile` render, and that the
landing page's live ticker shows prices (it reads them from the ER).

## House bot (VM)

The VM runs other services, so the bot stays inside its own container and directories.

| Path on the VM                   | Holds                                                  |
| -------------------------------- | ------------------------------------------------------ |
| `~/market-clash-bot/app/`        | build context, synced from the repository (no secrets) |
| `~/market-clash-bot/state/keys/` | the bot's devnet key files (mode 600)                  |
| `~/market-clash-bot/state/data/` | session keys and move salts (one `bot-N/` dir per key) |

Deploy a commit (here `main`), so the image is exactly what was reviewed:

```bash
git archive --format=tar main package.json pnpm-lock.yaml pnpm-workspace.yaml \
  tsconfig.json .dockerignore src scripts/house-bot.ts deploy |
  ssh ubuntu@<vm> 'rm -rf ~/market-clash-bot/app && mkdir -p ~/market-clash-bot/app &&
    tar -x -C ~/market-clash-bot/app'
ssh ubuntu@<vm> 'cd ~/market-clash-bot/app && BOT_UID=$(id -u) BOT_GID=$(id -g) \
  HOUSE_BOT_STATE=$HOME/market-clash-bot/state \
  docker compose -f deploy/house-bot/compose.yaml up -d --build'
```

The first start on a new host also sets `HOUSE_BOT_CREATE=1`, which creates the key file
and logs its address. Start it again without that variable, so a missing file stops the
bot instead of replacing its identity.

To run a pool, list key files in `HOUSE_BOT_KEYPAIRS` (comma-separated, e.g.
`/state/keys/bot-1.json,/state/keys/bot-2.json`). Each appears in the start log with its
public key: put the addresses in Vercel as `NEXT_PUBLIC_HOUSE_BOT` (first) and
`NEXT_PUBLIC_HOUSE_BOTS` (the rest). Each worker onboards and tops up from the faucet on
its own; if the faucet rate-limits a fresh worker, send it a little devnet SOL. Run once
with `HOUSE_BOT_CREATE=1` to mint missing key files, then restart without it.

Checks:

- `docker logs --tail 50 market-clash-house-bot` shows JSON lines per public key:
  `Joined match`, `Committed`, `Revealing`, `Settled`, `Claimed reward`.
- An "Anyone" match created on the site is joined within about 10 seconds, and a "house
  bot" match within about 2 seconds (the bot hears invitations over a websocket and
  falls back to a lobby scan every second; a direct invitation is not held back by the
  creator's other live match). `Joined match` logs `waitedSecs`.
- The bot asks the faucet for SOL when its balance drops below 0.5 SOL. If the faucet is
  closed, send it devnet SOL from any funded wallet.

The bot never joins staked matches and refuses to start against anything but devnet.
Stopping it (`docker compose ... down`) only leaves its live rounds to time out. The
program's deadlines let the opponent advance and finish without it.
