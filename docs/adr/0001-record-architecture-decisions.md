# 0001. Record architecture decisions

- Status: Accepted
- Date: 2026-12-18

## Context

Market Clash is maintained by a solo engineer working primarily through Claude Code. AI
sessions start without memory of earlier sessions, so decisions that live only in chat
history or commit messages get rediscovered (or silently reversed) later.

## Decision

Record significant decisions as lightweight ADRs in `docs/adr/`, following the process in
[`docs/adr/README.md`](README.md). Unresolved questions that affect architecture are
recorded with status **Open** so they are visible rather than implicitly decided.

## Consequences

- Each architectural change carries a short written justification in the same commit.
- `CLAUDE.md` points sessions at this directory before they change a boundary.
- ADRs are cheap to write; they must stay short to remain read.
