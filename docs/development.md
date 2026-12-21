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
The production bot is described in [operations](operations.md).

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
