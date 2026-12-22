# Development

## Prerequisites

| Tool       | Version    | Notes                                                         |
| ---------- | ---------- | ------------------------------------------------------------- |
| Node.js    | 26 (LTS)   | `.node-version`; any version manager that reads it works      |
| pnpm       | 12.29.0    | Pinned by `packageManager`; pnpm switches to it automatically |
| Rust       | via rustup | `anchor/rust-toolchain.toml` pins 1.89.0 for program work     |
| Solana CLI | 3.1.14     | `solana --version`                                            |
| Anchor CLI | 1.2.2      | `avm install 1.2.2 && avm use 1.2.2`; an older CLI only warns |

Rust, Solana and Anchor are only needed for `anchor/`. The web app needs Node and pnpm.

## Setup

```bash
pnpm install
cp .env.example .env.local   # optional; defaults target devnet
pnpm dev                     # http://localhost:3000, /play mounts the game runtime
```

## Commands

| Command               | What it does                                                         |
| --------------------- | -------------------------------------------------------------------- |
| `pnpm dev`            | Next.js dev server (Turbopack)                                       |
| `pnpm build`          | Production build; validates env first                                |
| `pnpm check`          | format check, lint, typecheck, unit tests, skill lock (CI runs this) |
| `pnpm test`           | Vitest once; `pnpm test:watch` to watch                              |
| `pnpm lint`           | ESLint, zero warnings allowed                                        |
| `pnpm typecheck`      | Route type generation + `tsc --noEmit`                               |
| `pnpm format`         | Prettier write                                                       |
| `pnpm clean`          | Remove `.next`, coverage and TypeScript build info                   |
| `pnpm skills:verify`  | Check vendored agent skills match `.claude/skills.lock.json`         |
| `pnpm anchor:check`   | Program fmt, clippy, LiteSVM tests (SBPF v0) and deploy build (v3)   |
| `pnpm anchor:build`   | Deploy build only (SBPF v3, ADR 0011)                                |
| `pnpm anchor:test`    | Test build (SBPF v0) + unit and LiteSVM tests                        |
| `pnpm idl:sync`       | Copy the program IDL and types into `src/chain/idl/` after a build   |
| `anchor run e2e`      | From `anchor/`, with `--provider.cluster devnet`: full devnet match  |
| `pnpm bot`            | Run the house bot locally (see below)                                |
| `pnpm cards:generate` | Regenerate the card art and metadata in `public/cards/`              |

CI (`.github/workflows/ci.yml`) runs `pnpm check`, `pnpm build` and `make -C anchor check`.

## Playing locally

The default devnet RPC grants airdrops, so the **Guest wallet (devnet)** in the wallet menu
is all a browser needs: the lobby funds it and claims the starter cards in one click.

To have an opponent, run a house bot of your own. It needs a devnet key file outside the
repository; it funds and onboards itself:

```bash
HOUSE_BOT_KEYPAIR=~/.config/market-clash/dev-bot.json HOUSE_BOT_CREATE=1 \
HOUSE_BOT_OPEN_AFTER=3 pnpm bot
```

Then create an "Anyone" match: the bot takes it after 3 seconds. To offer "Play the house
bot" in the lobby, set `NEXT_PUBLIC_HOUSE_BOT` to the bot's address (logged at start) in
your local env file. To run several bots from one process, set
`HOUSE_BOT_KEYPAIRS=~/.config/market-clash/bot-1.json,~/.config/market-clash/bot-2.json`
and list their addresses in `NEXT_PUBLIC_HOUSE_BOT` plus `NEXT_PUBLIC_HOUSE_BOTS`. Every
variable is documented in `scripts/house-bot.ts` and validated by `src/bot/config.ts`.

## Deployment

Everything runs on Solana **devnet**.

| Piece     | Where                                                       | Ships by                                                              |
| --------- | ----------------------------------------------------------- | --------------------------------------------------------------------- |
| Web app   | Vercel project `market-clash`: market-clash-game.vercel.app | `vercel deploy --prod` (Vercel CLI)                                   |
| Program   | devnet `9XvWmQJ3LhWn9N2BPJPSh2XrjPeVRpGSqMBJqzkwQuY4`       | Agave CLI ≥ 4.4 ([onchain](onchain.md))                               |
| House bot | Oracle Cloud VM, Docker container `market-clash-house-bot`  | `docker compose` ([ADR 0012](adr/0012-house-bot-opponent-service.md)) |
| Card art  | `public/cards/` on the web app (URIs in onchain metadata)   | `pnpm cards:generate`, then a web deploy                              |

### Web app (Vercel)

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

### House bot (VM)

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

## Conventions

- **Tests** live next to the code as `*.test.ts(x)`. Program tests live in
  `anchor/programs/market-clash/tests/`.
- **Imports** across directories use `@/`; layer rules are lint-enforced
  ([architecture](architecture.md)).
- **Config** comes from `@/env` only; adding a variable means updating `src/env.ts` and
  `.env.example`.
- **Logging** goes through `@/lib/logger` (`logger.child({ scope })`), never bare `console`.
- **Dependencies** are added with exact versions; check compatibility before adding and record
  version-line changes in an ADR.
- **Commits** follow Conventional Commits (`feat(game): …`, `fix(chain): …`), one logical
  change each, with checks passing.

## Troubleshooting

| Symptom                                                         | Fix                                                                                          |
| --------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Type errors that do not match the code after editing `tsconfig` | `pnpm clean` (TypeScript build info can go stale)                                            |
| `Invalid environment variables` on dev/build                    | Compare `.env.local` with `.env.example`                                                     |
| Anchor warns that `anchor-lang` and CLI versions differ         | Install Anchor CLI 1.2.2 (see prerequisites)                                                 |
| Anchor reports a program ID mismatch on a fresh clone           | Expected for local builds; see [onchain](onchain.md#program-identity-and-keys)               |
| LiteSVM fails to load the program (`InvalidAccountData`)        | The test binary has the wrong SBPF arch; run `pnpm anchor:test`, which builds v0 for LiteSVM |
