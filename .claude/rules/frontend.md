---
paths:
  - "src/app/**"
  - "src/components/**"
  - "src/**/*.css"
---

# Frontend rules

- Next.js 16 with Cache Components: read the guide in `node_modules/next/dist/docs/`
  before using a routing, caching, data or config API. Training data is out of date.
- Server Components by default. Add `"use client"` only to the smallest leaf that needs
  state, effects or browser APIs.
- Error boundaries receive `{ error, retry }` and render `ErrorFallback`, which logs the
  error and shows only the digest. Never render `error.message` to users.
- Read config from `@/env` only. Client values must be `NEXT_PUBLIC_*` and public; never
  put secrets in client-reachable code.
- Do not import `phaser` here. Mount the game through `GameHost`; import from `@/game/*`
  only with `import type` (lint-enforced).
- Wallet UX: show cluster, fee payer and effect before asking for a signature
  (`SigningNote`); never trust a result the client computed. Base-layer transactions are
  simulated before the wallet is asked (`sendInstructions`).
- Accessibility: semantic elements, labels, visible focus, `prefers-reduced-motion`.
  Review UI with the `web-design-guidelines` skill and performance-sensitive React with
  `vercel-react-best-practices`.
- Styling is Tailwind 4 utilities with system fonts (no remote fonts; builds stay offline).
- Test with Testing Library by role and accessible name. In UI tests, give `GameHost` a
  fake runtime through its `loadRuntime` prop instead of booting Phaser.
