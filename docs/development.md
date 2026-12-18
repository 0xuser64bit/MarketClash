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

| Command              | What it does                                                         |
| -------------------- | -------------------------------------------------------------------- |
| `pnpm dev`           | Next.js dev server (Turbopack)                                       |
| `pnpm build`         | Production build; validates env first                                |
| `pnpm check`         | format check, lint, typecheck, unit tests, skill lock (CI runs this) |
| `pnpm test`          | Vitest once; `pnpm test:watch` to watch                              |
| `pnpm lint`          | ESLint, zero warnings allowed                                        |
| `pnpm typecheck`     | Route type generation + `tsc --noEmit`                               |
| `pnpm format`        | Prettier write                                                       |
| `pnpm clean`         | Remove `.next`, coverage and TypeScript build info                   |
| `pnpm skills:verify` | Check vendored agent skills match `.claude/skills.lock.json`         |
| `pnpm anchor:check`  | Program fmt, clippy, build (SBPF v0) and LiteSVM tests               |
| `pnpm anchor:build`  | Program build only                                                   |
| `pnpm anchor:test`   | Program build + tests                                                |

CI (`.github/workflows/ci.yml`) runs `pnpm check`, `pnpm build` and `make -C anchor check`.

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

| Symptom                                                         | Fix                                                                                              |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Type errors that do not match the code after editing `tsconfig` | `pnpm clean` (TypeScript build info can go stale)                                                |
| `Invalid environment variables` on dev/build                    | Compare `.env.local` with `.env.example`                                                         |
| Anchor warns that `anchor-lang` and CLI versions differ         | Install Anchor CLI 1.2.2 (see prerequisites)                                                     |
| Anchor reports a program ID mismatch on a fresh clone           | Expected for local builds; see [onchain](onchain.md#program-identity-and-keys)                   |
| LiteSVM fails to load the program (`InvalidAccountData`)        | The binary was built with the wrong SBPF arch; build via `pnpm anchor:build`, not `anchor build` |
