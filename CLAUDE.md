# Market Clash

Competitive 1v1 collectible card game on Solana. **Status: devnet product** (program,
client and game; see `README.md`). Rules, cards and settlement live in the Anchor program;
the client renders and sends intents. Change gameplay only through `/program-change` or
`/game-change`.

@AGENTS.md

## Commands

- `pnpm check`: format check, lint, typecheck, tests, skill lock (run before every commit)
- `pnpm build`: production build; `pnpm dev`: local server on :3000
- `pnpm anchor:check`: program fmt, clippy, LiteSVM tests (SBPF v0), deploy build (v3)
- Use `pnpm anchor:build`, never bare `anchor build` (SBPF arch and tools, see ADR 0011)
- Workflows: `/commit-step`, `/new-adr`, `/program-change`, `/game-change`

## Where to look before changing

| Area                            | Read first                                                                   |
| ------------------------------- | ---------------------------------------------------------------------------- |
| Anything crossing directories   | `docs/architecture.md` (layer rules are lint-enforced)                       |
| `src/app`, `src/components`     | `node_modules/next/dist/docs/`, `.claude/rules/frontend.md`                  |
| `src/game`                      | `phaser4-core` skill, `.claude/rules/game.md`                                |
| `anchor/`, `src/chain`, wallets | `docs/architecture.md`, `docs/onchain.md`, `solana-dev`, `magicblock` skills |
| Env vars, secrets               | `src/env.ts`, ADR 0003                                                       |
| Why something is the way it is  | `docs/adr/README.md`                                                         |

## Rules

- Never invent an API. Read the installed package, its docs or the matching skill first.
- The client is untrusted: authoritative state, randomness, ownership and settlement are
  decided onchain. Treat signatures, keys and RPC data as security boundaries.
- Config only via `@/env`; logs only via `@/lib/logger`; errors as `AppError` codes.
- New dependency: exact version, check compatibility, record version-line changes in an ADR.
  No backend, database or paid service without an accepted ADR.
- Tests sit next to code (`*.test.ts(x)`); every change ships with tests and doc updates.
- Commits: Conventional Commits, one logical change, checks passing. No `Co-Authored-By`
  or other attribution trailers. Never amend, reset or discard changes you did not make.
- Review with the subagents in `.claude/agents/`: `onchain-security-reviewer` for
  `anchor/` and `src/chain`, `architecture-reviewer` for cross-cutting changes,
  `commit-reviewer` before each commit.
- Claude Code setup: path rules in `.claude/rules/`, project skills in `.claude/skills/`,
  policy and hooks in `.claude/settings.json` / `.claude/hooks/` (ADR 0010).
- Vendored skills in `.claude/skills` are read-only (`pnpm skills:verify`).
- Chain client libraries, ER usage and card assets follow ADRs 0006 to 0008; SBPF v3
  deploys follow ADR 0011. Changing any of them needs a superseding ADR.
