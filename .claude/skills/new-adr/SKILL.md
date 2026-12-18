---
name: new-adr
description: "Write an Architecture Decision Record in docs/adr with the next number and add it to the index. Use when a change adds or replaces a framework, SDK or toolchain line, moves a layer boundary, changes a trust, signing, randomness or settlement assumption, or resolves an Open ADR."
argument-hint: "<decision title>"
---

# New ADR

Decision: $ARGUMENTS

1. Read `docs/adr/README.md` (when to write one, process, index). If an existing ADR
   already covers this, update the work to follow it, or supersede it. Never rewrite an
   accepted ADR's decision: the new ADR supersedes it and the old one's status becomes
   `Superseded by NNNN`.
2. Take the next number after the highest `docs/adr/NNNN-*.md` and copy
   `docs/adr/0000-template.md` to `NNNN-short-kebab-title.md`. The title is imperative or a
   noun phrase.
3. Fill it in:
   - **Context:** facts with versions, links and the date checked. Verify each one against
     installed packages, their docs or a skill. Never write from memory.
   - **Decision:** the choice, stated plainly, without implementation detail.
   - **Consequences:** what gets easier, what gets harder, and what to revisit and when.
4. Pick the status. Use `Accepted` when the decision ships in the same commit as the code
   it governs. For an unresolved question, use `Open` and replace Decision with "Direction"
   or "Options", plus "Questions to resolve" and "Decide when".
5. Add the row to the index in `docs/adr/README.md`. Link the ADR from the docs that
   depend on it (`docs/architecture.md`, `docs/integrations.md`, `docs/onchain.md`).
6. Run `pnpm format:check`. Commit the ADR with the change it records, unless it only
   records an open question.
