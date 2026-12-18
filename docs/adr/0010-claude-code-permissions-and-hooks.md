# 0010. Claude Code permissions and hooks

- Status: Accepted
- Date: 2026-12-18

## Context

Claude Code runs commands and edits files in this repository. The failure modes that
matter here are reading secrets into the model context (ADR 0003), editing generated or
vendored files (ADR 0009), discarding uncommitted work, targeting mainnet by accident, and
formatting drift. Written rules alone do not prevent these; settings and hooks run
deterministically on every tool call.

## Decision

Commit `.claude/settings.json` with:

- **deny:** reading `.env` files (except `.env.example`), keypairs, `id.json`, `*.pem` and
  `~/.config/solana/`. A read deny also blocks edits.
- **ask:** dependency changes, `npx`/`pnpm dlx`, network downloads, `git push`, program
  deploys, SOL transfers and airdrops, key generation, `rm -rf`.
- **allow:** the project's check, test, lint, format and build commands, and read-only git.
- **PreToolUse hook** (`.claude/hooks/pre-tool-use.mjs`): denies shell commands that name
  secret files and commits with attribution trailers; denies edits to lockfiles,
  `node_modules`, `AGENTS.md` and vendored skills; asks before destructive git commands,
  Solana commands aimed at mainnet, and edits to the agent's own settings or hooks.
- **PostToolUse hook** (`.claude/hooks/post-tool-use.mjs`): runs Prettier or rustfmt on the
  edited file and reports syntax errors back to Claude.

Hook logic is pure functions in `.claude/hooks/policy.mjs`, unit-tested as part of
`pnpm test`. Personal overrides go in `.claude/settings.local.json` (gitignored).

## Consequences

- These are guardrails against mistakes, not a sandbox: a determined shell command can
  evade pattern matching. Secrets must still never be placed where tools can read them,
  and CI remains the real gate.
- Shell commands are matched as text, heredocs included, so a command that only mentions a
  secret file name (for example a heredoc writing documentation) is denied. Write such text
  with the file tools, which the hook checks by path. Commit messages are exempt.
- Hooks require Node (already required).
- False positives (for example `ls .env`) are resolved by the user running the command, not
  by widening the patterns casually.
