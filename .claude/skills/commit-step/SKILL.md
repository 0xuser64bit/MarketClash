---
name: commit-step
description: "Deliver one step of work as a single reviewed Conventional Commit in Market Clash: scope it, change only what it needs, add tests and docs, run checks, review the diff, commit. Use when asked to implement something commit by commit, or to commit a change."
argument-hint: "<what this step does>"
---

# One step, one commit

Step: $ARGUMENTS

1. **Scope.** Say in two sentences what changes and why. If the step mixes unrelated
   concerns, split it and do the parts in order, one commit each.
2. **Check the tree.** Run `git status --short`. Never stage, amend, reset, restore or
   discard changes you did not make; leave them uncommitted and mention them.
3. **Read before writing.** Use the "Where to look" table in `CLAUDE.md` and load the
   matching skill. Never call an API you have not seen in installed code, docs or a skill.
4. **Change only what the step needs.** No drive-by refactors or speculative options.
5. **Tests and docs in the same step.** Tests sit next to the code (`*.test.ts(x)`;
   LiteSVM for the program). Update `docs/` when behaviour or a boundary changes; write an
   ADR with `/new-adr` when a version line, boundary or trust assumption changes.
6. **Run the checks for what changed** and fix every failure:
   - always `pnpm check`
   - `pnpm build` for app, config or dependency changes
   - `pnpm anchor:check` for anything under `anchor/`
7. **Review the diff.** Stage files by name (never `git add -A`), then read
   `git diff --staged`. Remove leftovers and anything more complex than the problem needs.
   Check every doc claim is true now. Run the `commit-reviewer` subagent, plus
   `onchain-security-reviewer` for `anchor/` or `src/chain` and `architecture-reviewer`
   for new modules, dependencies or cross-directory changes. Fix what they find.
8. **Commit** with `type(scope): imperative summary` (72 characters at most) and a body
   that says why.
   - Types: feat, fix, refactor, test, docs, chore, ci, build, perf.
   - Scopes: app, game, chain, anchor, lib, config, claude, skills, ci, deps.
   - No attribution trailers. Never amend; a correction is a new commit.
9. **Report** the commit hash, what changed, the check results and anything you could not
   verify.
