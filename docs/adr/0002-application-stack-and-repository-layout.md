# 0002. Application stack and repository layout

- Status: Accepted
- Date: 2026-12-18

## Context

Market Clash needs a web application (Next.js), a game runtime (Phaser) and Solana programs
(Anchor). It is maintained by one engineer with Claude Code. Versions below were verified
against the npm registry and crates.io on 2026-12-18.

## Decision

**One Node package at the repository root, no monorepo tooling.** The Next.js app, the Phaser
runtime and shared TypeScript utilities live under `src/` and share one `package.json` and
one lockfile. The Anchor workspace lives in its own `anchor/` directory with its own Cargo
workspace (see ADR 0005). No pnpm workspaces, Turborepo or Nx: there is only one JS package,
so they would add configuration without removing any. `pnpm-workspace.yaml` exists only
because pnpm 12 reads its settings from it.

| Concern         | Choice                                            | Reason                                                                                                                                                                                  |
| --------------- | ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Runtime         | Node 26 (Active LTS), `.node-version`             | Current LTS; satisfies Next (>=20.9) and Vitest (>=26 branch).                                                                                                                          |
| Package manager | pnpm 12.29.0 via `packageManager`                 | Strict `node_modules`, install-script allowlist (`allowBuilds`), supply-chain policy checks.                                                                                            |
| Versions        | Exact versions (`savePrefix: ""`) + lockfile      | Upgrades are explicit, reviewable diffs.                                                                                                                                                |
| Framework       | Next.js 16.5.3, React 19.3.1, App Router          | Current stable. Config kept as `create-next-app@16.5.3` generated it (Cache Components, Partial Prefetching, Turbopack).                                                                 |
| Language        | **TypeScript 6.0.3, not 7.x**                     | npm `latest` is 7.1.2, but TS 7 replaces the compiler API, and both `typescript-eslint` and `eslint-config-next` 16.5.3 declare `typescript >=4.8.4 <6.1.0`. Revisit when they support 7. |
| Lint            | ESLint 10 + `eslint-config-next`                  | Matches Next's official template. `eslint-plugin-{react,jsx-a11y,import}` have not widened their peer range to ESLint 10; accepted via `pnpm-workspace.yaml` overrides (ESLint 9 is EOL). |
| Styling         | Tailwind CSS 4 via `@tailwindcss/turbopack`        | `create-next-app` default; no PostCSS config needed.                                                                                                                                    |
| Fonts           | System font stack, no `next/font/google`          | Keeps `next build` hermetic: no network fetch at build time.                                                                                                                            |

## Consequences

- `pnpm typecheck` runs `next typegen` first, because route types (`LayoutProps`, `PageProps`)
  are generated globals.
- `AGENTS.md` contains blocks managed by Next.js (`next dev` rewrites them). Commit those
  changes rather than reverting them.
- Upgrading TypeScript to 7.x or dropping the ESLint peer overrides requires a new ADR.
