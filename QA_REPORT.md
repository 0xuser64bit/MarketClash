# Market Clash — QA Report

Date: 2026-12-20  
Scope: entire repository (`src/`, `anchor/`, `scripts/`, CI/config), local and devnet read-only verification  
QA engineer: independent adversarial review and remediation pass

## 1. Executive summary

Market Clash is a Next.js 16 / React 19 / Phaser 4 client backed by an Anchor 1.2 program on Solana devnet with MagicBlock Ephemeral Rollups, VRF and a live pricing oracle. There is no application database or backend dependency; authoritative state is in program accounts, and the only service is the optional house bot.

**Result:** all automated quality gates pass after remediation. I found and fixed **24 distinct defects** (2 in the on-chain program, 22 in the client/bot) across 20 fix commits, plus added regression tests and one missing on-chain test. Two of the fixes address on-chain fairness/randomness odds; one addresses account isolation when switching wallets in a shared browser; the rest address first-run onboarding, stuck automatic flows, malformed account/storage input, incorrect state display, and misleading transaction copy.

**Release readiness: conditionally ready for the devnet/hackathon demo; not ready for mainnet.** The documented mainnet blockers (audit, custody, mainnet ADR, dependency review) still apply. A full live devnet match with real wallet signatures/VRF/ER transactions was **not** re-run in this session; the devnet read path and guest-wallet connect were verified in a real browser, while transaction settlement paths were verified with LiteSVM and unit/component tests. Dependency audit also reports transitive advisories (see §7).

## 2. Architecture and testing scope

| Area                           | What was reviewed                                                                                                                                                                    |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `anchor/programs/market-clash` | Program state machine, instruction guards, PDA/ownership checks, scoring, oracle validation, VRF callback, settlement, reward rolls, Token-2022 minting                              |
| `src/chain`                    | Instruction builders, account decoders/fetchers, PDA derivation, sessions/salts, autopilot planning, transaction sending/simulation, faucet, ER latency, oracle decoding             |
| `src/components`               | Landing, lobby/onboarding/create/join/my matches, match room, arena model, move ticket, result slip, proof panel, collection, leaderboard, wallet button/guest wallet, UI primitives |
| `src/game`                     | Phaser scene, arena state mapping, game host lifecycle, headless runtime                                                                                                             |
| `src/bot`                      | Config validation, file store, strategy, house-bot loop/claims/settlements                                                                                                           |
| `scripts`                      | Card generator, IDL sync, skills verification, house-bot entry, devnet E2E script (reviewed, not executed)                                                                           |
| Tooling/CI                     | `pnpm check`, `pnpm build`, `make -C anchor check`, GitHub Actions workflow, env validation, dependency audit                                                                        |

Out of scope / not applicable: no HTTP API routes, no SQL/NoSQL database, no AI/LLM feature, no payment processor, no email.

## 3. Tests executed and actual results

### 3.1 Final automated gates

| Command                | Result                                                                                                                                                           |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm check`           | **PASS** — Prettier clean, ESLint 0 warnings, TypeScript clean, Vitest **57 files / 344 tests passed**, skills lock verified                                     |
| `pnpm build`           | **PASS** — Next.js 16.5.3 production build; routes `/`, `/play`, `/collection`, `/leaderboard`, `/match/[address]`, `/_not-found` generated                      |
| `make -C anchor check` | **PASS** — rustfmt check, clippy `-D warnings`, LiteSVM v0 build, **59 tests passed** (24 unit + 6 cards + 7 lobby + 20 match + 2 program), SBPF v3 deploy build |
| `pnpm audit --prod`    | **12 advisories** — 7 high, 4 moderate, 1 low (transitive; see §7)                                                                                               |

Baseline before this pass: `pnpm check` 53 files / 312 tests; Anchor 55 tests. The final suite has **+32 web tests** and **+4 Anchor tests** covering previously untested paths (match room, onboarding, hook lifecycle, session corruption, oracle bounds, autopilot planning, reward eligibility, free-match settlement, unbiased randomness).

Local toolchain note: the installed Anchor CLI is 1.2.0; `make -C anchor build` warned that 1.2.2 is not installed with `avm` and used 1.2.0. CI pins and verifies 1.2.2. The SBPF v3 build still completed successfully.

### 3.2 Browser / exploratory testing (Chromium headless via Playwright, no project dependency added)

Verified against a local dev server with live devnet reads:

- `/` renders, live oracle ticker populated all six assets with prices and basis-point changes, no console/page errors.
- `/play` guest-wallet picker opens, **Guest wallet (devnet)** connects after genesis check; onboarding screen shows low-balance faucet explanation and correct copy. No transactions were signed.
- `/collection` and `/leaderboard` render; leaderboard loads real devnet profiles (6+ rows).
- `/match/not-a-key` shows "That is not a match address."; `/match/111…111` shows "No such match."; `/match/6r9w…Ywdj` (program Config PDA, program-owned non-match account) shows "No such match." with **no unhandled rejection** after the `useMatch` fix.
- `/definitely-not-here` returns HTTP 404 and the custom not-found page.
- Mobile viewport 375×812: no horizontal overflow on `/`, `/play`, `/collection`, `/leaderboard`, `/match/not-a-key`, `/nope`; mobile navigation visible.
- DOM audit on those routes: no unnamed buttons/links/form controls, no images missing `alt`, no duplicate IDs.
- RPC-failure browser test: blocking `rpc.magicblock.app` on `/leaderboard` shows "Could not read the leaderboard" + "Try again" instead of "No ranked matches yet."
- Devnet E2E script (`scripts/e2e-devnet.ts`) was **not executed** to avoid creating real devnet transactions; it was reviewed for correctness.

## 4. Features and workflows tested

| Feature / workflow                                                                                                                        | Coverage                           | Evidence                                                                                                                 |
| ----------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Landing page, live oracle ticker, scoring examples, card specimens                                                                        | Unit/component + browser           | `page.test.tsx`, `card-art.test.ts`, Playwright ticker check                                                             |
| Guest wallet create/restore/refuse mainnet/refuse wrong cluster/no storage                                                                | Unit + browser connect             | `guest-wallet.test.ts`, Playwright connect                                                                               |
| Wallet picker/account menu/copy/disconnect                                                                                                | Component                          | `wallet-button.test.tsx`                                                                                                 |
| Profile + starter-card onboarding, partial claims, faucet threshold, balance errors                                                       | Component + chain + LiteSVM        | `onboarding.test.tsx`, `onboarding.test.ts`, `test_cards.rs`                                                             |
| Create match: loadout, opponent/invite, stakes, window, ER selection, double submit                                                       | Component + chain + LiteSVM        | `create-match.test.tsx`, `lobby.test.ts`, `test_lobby.rs`                                                                |
| Join/cancel/delegate, invite/self-join/session-key rules                                                                                  | Chain + LiteSVM                    | `lobby.test.ts`, `test_lobby.rs`                                                                                         |
| Match room: live/base states, move ticket, commit/reveal, autopilot, timers, arena mapping, result slip, proof panel                      | Component + unit + headless Phaser | `match-room.test.tsx`, `arena-model.test.ts`, `arena-scene.test.ts`, `autopilot.test.ts`                                 |
| Session keys, move salts, retries, rotation/restore storage                                                                               | Unit/component                     | `session.test.ts`, `match-room.test.tsx`, `autopilot.test.ts`                                                            |
| Collection binder/filter/empty/error                                                                                                      | Component                          | `collection.test.tsx`                                                                                                    |
| Leaderboard ranking/current player/empty/error                                                                                            | Component + browser                | `leaderboard.test.tsx`, Playwright                                                                                       |
| Full 3-round match, forfeits, deadlines, late close, stale/invalid feeds, stall void, VRF callback, settlement, rewards, session rotation | LiteSVM                            | `test_match.rs`, `state.rs` unit tests                                                                                   |
| Free-match settlement without vault                                                                                                       | LiteSVM (new test)                 | `a_free_match_settles_without_a_vault`                                                                                   |
| House bot strategy/config/file store/claim/upkeep                                                                                         | Unit + review                      | `strategy.test.ts`, `config.test.ts`, `file-store.test.ts`, `house-bot.test.ts`; bot network loop reviewed, not live-run |
| Build/format/lint/types/CI                                                                                                                | Command gates                      | §3.1                                                                                                                     |

## 5. Discovered bugs and fixes

All fixes are separate commits on `main`; each has a regression test that failed before the fix (except where noted as a test-only addition). Severity is classified Critical / High / Medium / Low.

| #   | Severity  | Bug, reproduction, root cause, fix                                                                                                                                                                                                                                                                                                                                                                                                                                   | Commit               |
| --- | --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| 1   | **High**  | **On-chain market-event odds were biased.** `Match::start` took a uniform byte and did `roll % 100`; 256 is not divisible by 100, so Calm occurred **35.2%** (3164/9000 observed) instead of 30%, and the other odds drifted. Fixed by rejection-sampling a 16-bit hash value below 65,000 (650 full cycles) and mapping a uniform 0..99 bucket. Added exact-bucket and empirical distribution tests.                                                                | `de98f7b`            |
| 2   | Low       | **Reward rarity/asset rolls had modulo bias.** `u16 % 1000` and `byte % 6` made Common 50.35% and assets 0–3 slightly more likely. Fixed with rejection sampling for both (full cycles: <65,000 for rarity, <252 for asset) and tests for the accepted distributions.                                                                                                                                                                                                | `59b8c2e`            |
| 3   | **High**  | **Onboarding raced its own profile read and skipped the faucet while balance was unknown.** Clicking "Claim starter cards" before the child `useProfile` fetch resolved sent `create_profile` for an existing profile; an empty wallet with `balance === undefined` skipped the faucet and failed. Fixed by passing the lobby's profile into `Onboarding` and disabling the action until the balance is known; later added a retry path when the balance read fails. | `2499f1c`, `a7a3346` |
| 4   | **High**  | **A connected non-player could act for another wallet's stored session seat.** `MatchRoom` fell back to a localStorage session key even when a different wallet was connected; `MyMatches` also listed delegated matches from other wallets. Fixed so a connected wallet that is not a player is a spectator, and local matches are filtered to the connected wallet; added MatchRoom/MyMatches tests.                                                               | `9991362`, `85f019f` |
| 5   | Medium    | **`useMatch` hung on undecodable program-owned accounts and kept the previous match across address changes.** Visiting a valid address holding a non-match program account (e.g. the Config PDA) threw an unhandled rejection from background polling; navigating between match rooms briefly showed the old match. Fixed with guarded decoding, missing-state publication, and address-keyed state; hook tests added.                                               | `ccf3674`            |
| 6   | Medium    | **Corrupt localStorage move records crashed session reads/autopilot.** `moves: null` or malformed candidates threw from `loadMoves`/`loadMove`, breaking the autopilot loop and match render. Fixed by sanitizing the moves map and skipping invalid candidates while preserving the session key; tests added.                                                                                                                                                       | `0503d19`            |
| 7   | Medium    | **Truncated Partial oracle updates threw instead of returning null**, freezing price reads; unknown verification levels were treated as Full. Added bounds and level checks with tests.                                                                                                                                                                                                                                                                              | `0bc20c8`            |
| 8   | Medium    | **Empty allowed-validator list crashed the picker.** `nearestValidator([])` threw `Reduce of empty array`, and CreateMatch had no explanation/guard. Fixed with empty handling, a measured-key state, an alert, and disabled creation; tests added.                                                                                                                                                                                                                  | `5e8b260`            |
| 9   | Medium    | **Unreachable validator pings could stall the create-match form indefinitely**, and all-failed pings displayed `Infinity ms`. Added a 4-second probe timeout and only show finite latencies; tests added.                                                                                                                                                                                                                                                            | `f5931f1`, `b191999` |
| 10  | Medium    | **Autopilot/house bot stalled a closed window when stored candidates did not match the commitment.** They selected `reveal` whenever any candidate existed, then gave up without advancing. Added `planAutoAction` to resolve the matching move first and fall back to `advance`; tests added.                                                                                                                                                                       | `5166bb7`            |
| 11  | Medium    | **House bot retried `claim_reward` forever on walkover wins.** `reward_eligible` was not mirrored client-side, so ineligible wins looped every 5 seconds. Added `rewardEligible` mirror, bot guard, and hid the claim button with an explanation for ineligible wins; tests added.                                                                                                                                                                                   | `5166bb7`            |
| 12  | Medium    | **Arena showed the newest retry instead of the committed move** when a lost commit response caused retries. MatchRoom now resolves the candidate whose hash matches the on-chain commitment; regression test added.                                                                                                                                                                                                                                                  | `42c9573`            |
| 13  | Medium    | **RPC failures looked like empty/onboarding states.** Lobby asked existing players to onboard when profile/card reads failed; Collection/Leaderboard showed "No cards yet"/"No ranked matches yet" and no retry; Join dialog showed nothing while loading. Added error alerts with retry and loading feedback; component tests added.                                                                                                                                | `af665f9`            |
| 14  | Medium    | **Voided-match settlement copy claimed ratings were recorded.** Program leaves profiles untouched for voided matches. Updated result/signing copy to say stakes are refunded and no ratings change; MatchRoom test added.                                                                                                                                                                                                                                            | `665addb`            |
| 15  | Medium    | **Self-invites were only rejected on-chain and double form submission created two matches.** Added client validation against the signer and an in-flight submit guard; tests added.                                                                                                                                                                                                                                                                                  | `afea2a8`            |
| 16  | Medium    | **`onboard` sent an empty transaction when all starters were claimed**, and the bot called it whenever fewer than three cards were visible. Added a clear error and bot guard; test added.                                                                                                                                                                                                                                                                           | `f22493c`            |
| 17  | Low       | **Unsynced chain clock showed a commit timer of ~1 billion seconds**, and card picks carried over between match rooms. Timer is now hidden until chain time is known; pick state is keyed by match address; tests added.                                                                                                                                                                                                                                             | `c2a671e`            |
| 18  | Low       | **Arena showed forfeited seats as "No move"** and showed negative margin to spectators when seat 1 won. Fixed both; tests added.                                                                                                                                                                                                                                                                                                                                     | `b21a4b6`            |
| 19  | Low       | **Clipboard without `navigator.clipboard` threw synchronously** instead of showing blocked-copy feedback. Fixed with a promise boundary; test added.                                                                                                                                                                                                                                                                                                                 | `dc50f91`            |
| 20  | Test-only | **Free-match settlement path was untested** (vault never funded). Added a LiteSVM test confirming settlement/rating updates and zero vault balance.                                                                                                                                                                                                                                                                                                                  | `c41a57c`            |

## 6. Security review findings

### Verified controls

- **Program authorization and account validation:** signer checks, PDA seeds, owner/discriminator checks, card ownership, distinct loadouts, session-key scope, VRF scoped identity and nonce binding, oracle feed address/owner/feed-id/discriminator/`posted_slot`/price/age validation, commitment binding to match/round/seat/card/direction/salt, deadline/forfeit rules, vault payout account binding, replay protection, and winner-only reward claim are covered by LiteSVM tests.
- **Session keys:** limited to `request_seed`, `commit_move`, `reveal_move`; wallet-only for create/join/cancel/delegate/rotate/settle/claim. Session-key cross-account UI issue found and fixed (#4).
- **Randomness fairness:** two modulo-bias defects fixed (#1, #2); VRF callback remains authenticated and correlated.
- **Client safety:** no `dangerouslySetInnerHTML`, `eval`, or untrusted HTML rendering found; external links use `noreferrer`; explorer URLs use fixed HTTPS prefixes; public env validation rejects malformed values; server error logging omits headers.
- **Guest wallet:** refuses mainnet, verifies devnet genesis hash before creating/using a key, and documents the localStorage trust boundary (ADR 0013). This remains a devnet-only design.
- **Malformed input hardening:** oracle decoding, localStorage records, match account decoding, and route addresses now fail closed into user-visible states rather than unhandled rejections.

### Open security / supply-chain risks

- **`pnpm audit --prod` reports 12 transitive advisories (7 high, 4 moderate, 1 low)**:
  - `toml` (high, multiple DoS/prototype-pollution advisories) via `@anchor-lang/core`.
  - `@phala/dcap-qvl` (high CRL handling) via `@magicblock-labs/ephemeral-rollups-sdk`.
  - `uuid` (moderate) and `stream-json` (moderate, 3 advisories) via `@solana/web3.js` → `jayson`.
  - `elliptic` (low) via `@phala/dcap-qvl`.
    These are pinned by the project's exact dependency/ADR policy; upgrading needs compatibility review and an ADR/version-line decision. Treat as a release blocker for mainnet, and review for devnet exposure (browser bundle / server).
- **Browser storage access:** `MatchRoom`, `useAutopilot`, `CreateMatch`, and `JoinDialog` still access `window.localStorage` directly; a browser that throws on storage access would hit the error boundary. Guest wallet handles this case, but the match room does not yet have a safe-storage fallback. Low likelihood on mainstream devnet browsers; recommended hardening.
- **No live devnet transaction replay in this QA pass:** on-chain authorization/economic paths are covered by LiteSVM and reviewed against the deployed program assumptions, but a final devnet E2E run is recommended before the demo.
- **Known architecture gap (documented in ADR 0006):** if an ER validator disappears while a match is delegated, recovery requires the Delegation Program rollback path, which is not wired.

## 7. Accessibility, performance, and reliability

### Accessibility

- Browser DOM checks found no unnamed interactive controls, no images without `alt`, and no duplicate IDs on the tested routes.
- Semantic headings/landmarks, skip link, visible focus outline, `prefers-reduced-motion`, native `<dialog>` modal, labelled fields/radios/checkboxes, and live regions are present.
- Contrast check of design tokens: used text/background pairs meet AA except intentional light-on-light pairs not used together; no automated axe/WCAG scan or screen-reader pass was run.
- Responsive check at 375 px found no horizontal overflow on tested pages; desktop 1280×800 checked.
- Cross-browser testing was limited to Chromium headless; Firefox/WebKit/mobile Safari were not run.

### Performance

- Production build succeeds; routes are static or partially prerendered as expected.
- RPC reads are chunked (100 accounts per `getMultipleAccountsInfo`/`getProgramAccounts` filter calls), polls pause when the tab is hidden, and blockhashes are cached for ER moves.
- `Leaderboard` and lobby queries fetch all profiles/open matches with no pagination; acceptable for devnet, a scalability risk as account counts grow.
- No load/stress test was run; Phaser headless tests cover lifecycle, not GPU/frame-rate performance on low-end devices.
- Duplicate Phaser registry event listeners (`SET_DATA` and key-specific change) cause `apply` to run twice per state update; no correctness failure observed, minor wasted work.

### Reliability

- Added timeout to validator latency probes; fixed unhandled decode/storage failures; fixed autopilot/bot stall and infinite retry loops; fixed error/retry UI states.
- `useProfile`/`useOwnedCards` still fetch once per key and rely on explicit retry/remount rather than periodic refresh; a transient empty/failed read now shows a retry but does not self-heal on a timer.
- House bot service loop was reviewed and unit-tested at the strategy/config/store boundary, but not run against devnet in this session.

## 8. Untested areas and remaining limitations

- **Live devnet full match (signing, delegation, VRF callback, oracle snapshots, commit-and-undelegate, settle, reward mint)** was not executed in this pass; `scripts/e2e-devnet.ts` was reviewed only. The earlier ADR 0006 validation records a successful devnet run on 2026-12-18, but that predates these QA changes (program logic changes only affect new matches' event/reward rolls).
- **House bot live loop** (joining/playing/settling on devnet) not executed; only pure strategy/config/file-store and helper paths tested.
- **Real wallet extensions** (Phantom/Backpack/Solflare/Mobile Wallet Adapter) not exercised; guest wallet and adapter unit behavior tested.
- **Cross-browser / real mobile devices** not tested; only Chromium headless and viewport emulation.
- **No axe-core automated accessibility scan**, no formal WCAG audit, no screen reader pass.
- **No fuzzing/property testing or formal verification** beyond LiteSVM boundary cases; no load/performance profiling.
- **Dependency advisories** listed in §6 remain open.
- **Local Anchor CLI version** was 1.2.0 (warning on build) rather than the CI-pinned 1.2.2; CI configuration remains correct.

## 9. Final release-readiness assessment

- **Devnet/hackathon demo:** **Ready with operational caveats.** All web checks/build, Anchor fmt/clippy/59 tests/SBPF v3 build, browser smoke checks, and new regression tests pass. The fixed defects covered first-run onboarding, wallet/session isolation, stuck match/bot flows, malformed RPC/storage input, and on-chain fairness odds.
- **Mainnet:** **Not ready.** Requires the documented security audit, multisig/upgrade-authority plan, mainnet ADR, dependency advisory remediation, live E2E validation against the final deployed program, and real-wallet/device testing.
- **Recommended next steps:** deploy the updated program to devnet, run `scripts/e2e-devnet.ts` once against it, run a full browser match with guest wallet + house bot, and review the transitive dependency advisories before any mainnet decision.
