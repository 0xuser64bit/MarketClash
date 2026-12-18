# 0003. Environment configuration and secrets

- Status: Accepted
- Date: 2026-12-18

## Context

The app will target several Solana clusters (localnet, devnet, later mainnet-beta). Mixing up
clusters, leaking a private RPC key into the browser bundle, or committing a keypair are
the most likely configuration failures for a solo Web3 project.

## Decision

- **One validated entry point.** `src/env.ts` declares every variable with Zod through
  `@t3-oss/env-nextjs`. `next.config.ts` imports it, so `next dev` and `next build` fail
  fast on invalid values. ESLint forbids `process.env` anywhere else in `src/`.
- **Public vs server.** `NEXT_PUBLIC_*` variables are inlined into client bundles and are
  treated as public. Secrets may only be added to the `server` schema; the library throws
  if one is read in the browser.
- **Environment separation by configuration, not code.** One build reads
  `NEXT_PUBLIC_SOLANA_CLUSTER` (`localnet` | `devnet` | `mainnet-beta`, default `devnet`).
  Mainnet has no default RPC endpoint and requires an explicit `NEXT_PUBLIC_SOLANA_RPC_URL`,
  a cross-field rule validated at build time.
- **Local values** live in `.env.local` (gitignored). `.env.example` documents every variable
  and is the only committed env file.
- **Keys never live in the repository.** `.gitignore` blocks `*keypair*.json`, `id.json`,
  `*.pem` and all `.env*` except the example. Wallet keys stay in the Solana CLI config
  (`~/.config/solana/`). Program deploy keypairs and upgrade authorities are managed outside
  the repo. A future deploy pipeline must use CI secrets, never committed files.

## Consequences

- Adding a variable means updating `src/env.ts`, `.env.example` and, if public, considering
  that it is visible to every user.
- A paid RPC key used from the browser must be domain-restricted at the provider.
- Hosting-provider environment scopes (preview vs production) map onto these variables
  when deployment is introduced. That needs its own ADR.
- The coding agent is denied the same secret files by project settings and hooks
  ([ADR 0010](0010-claude-code-permissions-and-hooks.md)).
