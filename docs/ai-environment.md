# AI development environment

Claude Code is the primary development environment. This page lists what it loads and
where everything lives.

## Context files

| File                        | Loaded                                            | Holds                                                      |
| --------------------------- | ------------------------------------------------- | ---------------------------------------------------------- |
| `CLAUDE.md`                 | Every session                                     | Status, commands, where to look, project-wide rules        |
| `AGENTS.md`                 | Imported by `CLAUDE.md`                           | Next.js notices, rewritten by `next dev`; do not hand-edit |
| `.claude/rules/frontend.md` | When working in `src/app`, `src/components`       | Next.js, React, UI and testing conventions                 |
| `.claude/rules/game.md`     | When working in `src/game`, `src/components/game` | Phaser lifecycle and the untrusted-renderer boundary       |
| `.claude/rules/solana.md`   | When working in `anchor/`, `src/chain`            | Program security, build and test rules                     |

Keep these short: they cost context in every matching session. Detail belongs in `docs/`,
which they point to.

## Permissions and hooks

`.claude/settings.json` denies reading secrets, asks before dependency changes, downloads,
pushes, deploys and key generation, and allows the project's check commands. Two hooks run
on every matching tool call:

| Hook                | Does                                                                                                                         |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `pre-tool-use.mjs`  | Denies secret access, attribution trailers and edits to generated or vendored files; asks before destructive git and mainnet |
| `post-tool-use.mjs` | Formats the edited file with Prettier or rustfmt and reports syntax errors                                                   |

Shell commands are matched as text, so write documentation that names secret files with the
file tools rather than a heredoc. Policy lives in `.claude/hooks/policy.mjs` with tests in
`hooks.test.mjs`; rationale and limits are in
[ADR 0010](adr/0010-claude-code-permissions-and-hooks.md). Personal overrides go in
`.claude/settings.local.json` (gitignored). `.claude/launch.json` defines the `web` dev
server for the desktop app's preview pane.

## Skills

| Skill                         | Source                                                                                          | Install               | Use for                                          |
| ----------------------------- | ----------------------------------------------------------------------------------------------- | --------------------- | ------------------------------------------------ |
| `magicblock`                  | [magicblock-labs/magicblock-dev-skill](https://github.com/magicblock-labs/magicblock-dev-skill) | vendored, locked      | Ephemeral Rollups, delegation, VRF, session keys |
| `solana-dev`                  | [solana-foundation/solana-dev-skill](https://github.com/solana-foundation/solana-dev-skill)     | vendored, locked      | Anchor, clients, wallets, testing, security      |
| `phaser4-core`                | `phaser` npm package (`node_modules/phaser/skills/`)                                            | pnpm link, on install | Phaser 4 rules and a map of the topic skills     |
| `vercel-react-best-practices` | [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills)                         | vendored, locked      | React and Next.js performance                    |
| `web-design-guidelines`       | [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills)                         | vendored, locked      | UI review against web interface guidelines       |

Pinned commits and file hashes are in `.claude/skills.lock.json`; the policy is
[ADR 0009](adr/0009-third-party-agent-skills.md).

`phaser4-core` links to other Phaser topic skills as `../<topic>/SKILL.md`. Only
`phaser4-core` is linked, so read those at `node_modules/phaser/skills/<topic>/SKILL.md`.

### Updating a vendored skill

```bash
node scripts/skills.mjs vendor solana-dev <commit-sha>   # fetch, copy, re-hash
git diff .claude/skills/solana-dev                        # read every change
pnpm skills:verify
```

Commit the update by itself (`chore(skills): update solana-dev to <sha>`).

### Linking another Phaser skill

Add it to `permissions.phaser.skills` in `pnpm-workspace.yaml` and run `pnpm install`.

## Project workflow skills

Project-owned skills in `.claude/skills/` (tracked, editable, formatted like other docs).
Invoke them as slash commands, or let Claude pick them by description.

| Skill             | Use for                                                                          |
| ----------------- | -------------------------------------------------------------------------------- |
| `/commit-step`    | One step as one reviewed Conventional Commit: scope, tests, docs, checks, review |
| `/new-adr`        | Next-numbered ADR from the template, added to the index                          |
| `/program-change` | Test-first change to the Anchor program with a security review                   |
| `/game-change`    | Phaser change with headless tests and a browser mount/dispose check              |

## Review subagents

Read-only reviewers in `.claude/agents/`. They report findings; the main session fixes.

| Agent                       | Model  | Run it                                                            |
| --------------------------- | ------ | ----------------------------------------------------------------- |
| `onchain-security-reviewer` | opus   | After any change under `anchor/` or `src/chain/`                  |
| `architecture-reviewer`     | sonnet | When a change adds a module or dependency, or crosses directories |
| `commit-reviewer`           | haiku  | Right before committing, on the staged diff                       |

New or changed agents load when a Claude Code session starts.
