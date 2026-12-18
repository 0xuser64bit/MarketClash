# 0009. Third-party agent skills

- Status: Accepted
- Date: 2026-12-18

## Context

Claude Code is the primary development environment. Official skills from MagicBlock, the
Solana Foundation, Phaser and Vercel carry current API knowledge that model training data
lacks. Skills are instructions loaded into the agent's context, so they are a supply-chain
input like any dependency: they can go stale, change silently upstream, or (if compromised)
carry injected instructions.

## Decision

- **Package-shipped skills are linked by pnpm.** `phaser4-core` ships inside `phaser`; pnpm
  links it into `.claude/skills` on install after an explicit `permissions` grant in
  `pnpm-workspace.yaml`, so it always matches the installed Phaser version. The link is
  gitignored.
- **Repository-hosted skills are vendored at a pinned commit.** `magicblock`, `solana-dev`,
  `vercel-react-best-practices` and `web-design-guidelines` are copied (never executed) by
  `scripts/skills.mjs` and recorded in `.claude/skills.lock.json` with repository, commit,
  license and a SHA-256 per file. `pnpm check` (and CI) runs `skills:verify`, so local
  edits or partial updates fail the build.
- Vendored skills are read-only and excluded from formatting. Updating one is a deliberate
  change: `node scripts/skills.mjs vendor <name> <commit>`, read the upstream diff, commit
  the result on its own.
- Only the skills the project needs are installed; other Phaser topic skills stay readable
  at `node_modules/phaser/skills/<topic>/SKILL.md` without being loaded by default.
- Skill content is guidance, not authority: project rules, ADRs and Claude Code permissions
  take precedence. Skills include install commands (`curl … | bash`, `cargo install`) that
  permissions route through confirmation.

## Consequences

- Skill updates are visible, reviewable diffs with provenance; nothing changes on its own.
- Vendored skills age. Re-vendor before starting work in their area if the pinned commit
  is old, and record the date checked in the integration docs.
- The `npx skills` installer and marketplace plugins are not used for these skills, which
  avoids running third-party installers but means updates are manual.
