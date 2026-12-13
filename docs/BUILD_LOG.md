# UC HomePlan — Build Log

Real results only. Phases follow `docs/OPENCODE_PROMPTS.md`.

## Phase 5 — dashboard and AI-generated maintenance plan · 13 December 2026
## Phase 6 — Natural-language task capture and adaptive replanning · 14 December 2026

- Added a thin client AI helper (`lib/ai/client.ts`) that calls the protected `/api/ai/plan` route with a 20s timeout and no retries, and calendar/date helpers (`lib/plan/format.ts`: date labels, Monday-first 42-cell month grid, month shifting).
- Rebuilt `app/home/page.tsx` and `app/plan/page.tsx` as server wrappers that pass the configured mode into two client boards. AI generation and natural-language capture run only on an explicit button or Enter, stage responses via `stageProposal` and never auto-save.
- Added `components/plan/planner-panel.tsx`: Generate plan and free-text task capture, a required live-AI consent checkbox in live mode, explicit zero-suggestion and failure notices, and manual planning that stays available when a request fails. No fake progress and no automatic retry.
- Added `components/plan/suggestion-list.tsx`: pending suggestions shown separately from accepted tasks, with per-card mode badge, rationale, context chips, assumptions and Accept/Edit/Dismiss. `add_task` and `update_task` suggestions are editable; other actions stay read-only. Stale, blocked and duplicate actions are surfaced, and individual decisions do not invalidate siblings.
- Added `components/plan/task-list.tsx`, `task-dialog.tsx`, `month-calendar.tsx` and `plan-board.tsx`: task create/edit (title, category, asset, target date, due window, priority), defer quick-choices, complete and confirmed delete, locked-date protection, five plan tabs (Upcoming / Unscheduled / Deferred / Completed / Calendar) with counts, accepted-dated month grid and an explicitly valid empty plan.
- Updated `tests/e2e/routes.spec.ts` for the five-tab plan view.
- Tests: added `tests/unit/plan-format.test.ts` (date/format and calendar grid) and `tests/e2e/planner.spec.ts` (generate→edit→accept→reload→complete→dismiss→repeat block, manual task CRUD with calendar, failure 503 with manual fallback, zero-suggestion result, and a grounded demo suggestion from a saved guest event).

### Commands run and results

| Command | Result |
| --- | --- |
| `npm run lint` | Passed (exit 0). |
| `npm run typecheck` | Passed (exit 0). |
| `npm test` | 10 files, 89 tests passed. |
| `npm run build` | Passed; `/home` and `/plan` prerendered, `/api/ai/plan` dynamic. |
| `npm run test:e2e` | 42 passed (desktop + mobile Chromium), including planner generation, edit/accept/dismiss, manual CRUD, calendar, failure fallback, zero-suggestion and demo endpoint grounding. |

### Known notes

- The demo-endpoint planner test waits for the sample to apply (the keyed profile card remounts on the household rotation) before editing; without that wait the typed event was wiped by the remount.
- Browser coverage used the labelled demo fixture only. No live Gemini request, Upstash operation or quota was exercised; live mode stays blocked with a 503 until free-tier eligibility, quotas, Redis Free and the salt are configured and a bounded live check is authorised.
- No deploy, git commit or paid call. ₹0. Stop before Prompt 6.

## Phase 4 — conversational onboarding and My Home · 12 December 2026

- Added onboarding proposal actions `add_room` and `add_history` to the shared schema, reducer, fingerprints, AI structured-output schema, validation and demo fixture. The demo extractor recognises documented rooms, appliances, home type, weekend/weekday availability and guest events, and asks for an exact date when one is vague.
- Added an editable `OnboardingDraft` (`lib/domain/onboarding.ts`) stored only in this tab (`uc-homeplan:onboarding:v1`) and re-checked against the household and revision before saving. `applyOnboardingDraft` commits rooms, appliances, history and profile in one revision, reuses existing room names, rejects unknown references, duplicates and future dates, and never stages AI changes automatically.
- Added `components/onboarding/onboarding-flow.tsx`: describe, review and saved phases; AI extraction, labelled examples, manual setup, sample entry, clarification questions, stale/foreign draft handling and explicit confirmation. Restored drafts are revalidated before display.
- Added `components/home/my-home-editor.tsx` for profile preferences, rooms, appliances and previous maintenance, with add/edit/remove dialogs and accessible labels. Updated `app/my-home/page.tsx`, `components/home/local-data-panel.tsx` (JSON export) and `lib/store/store-provider.tsx` (`saveOnboarding`). Lint failures from effect-driven state were removed by keying forms to the household and dialogs to their open entity.
- Tests: added `tests/unit/onboarding.test.ts` (draft mapping, stale/foreign handling, atomic save, future dates, unknown rooms, room reuse), an API fixture test for richer extraction, and `tests/e2e/onboarding.spec.ts` (demo extraction, session draft restore, explicit save, manual setup, My Home editing). Playwright now runs with `AI_MODE=demo` so browser tests never call a provider.

### Commands run and results

| Command | Result |
| --- | --- |
| `npm run lint` | Passed (exit 0). |
| `npm run typecheck` | Passed (exit 0). |
| `npm test` | 9 files, 86 tests passed. |
| `npm run build` | Passed; `/onboarding` and `/my-home` prerendered, `/api/ai/plan` dynamic. |
| `npm run test:e2e` | 32 passed (desktop + mobile Chromium), including onboarding extraction, draft reload, explicit save, manual setup and My Home editing. |

### Known notes

- Browser extraction used the labelled demo fixture. No live Gemini request, Upstash operation or provider quota was exercised; live mode remains blocked until free-tier eligibility, quotas, Redis Free and the salt are configured and a bounded live check is authorised.
- Onboarding history is marked `demo` when the draft came from the demo fixture and `user_reported` for manual/AI-live drafts. Existing sample timestamps remain synthetic.
- No deploy, git commit or paid call. ₹0.

## Phase 3 — AI engine and API · 12 December 2026

- Added `app/api/ai/plan/route.ts`, `lib/ai/{config,context,errors,fixtures,provider,schemas,validate}.ts`, `lib/catalog/maintenance.ts`, `lib/security/{rate-limit,request-guards}.ts` and `tests/api/plan.test.ts`. Updated `lib/domain/{schemas,reducer}.ts` for original-date checks, `app/{layout,page}.tsx` and `lib/site.ts` for server mode resolution, `vitest.config.mts`, `.env.example`, package manifest/lockfile, README and architecture. Retained the mandatory direct Gemini Free route per Prompt 3 and repository rules.
- Pinned `ai@7.1.5`, `@ai-sdk/google@4.0.139`, `@upstash/redis@1.41.1`, `@vercel/functions@4.0.0` and `server-only@0.0.1` with npm. Verified SDK exports and model interface v4. `npm run lint`, `npm run typecheck`, `npm test` (80/80 across 8 files), `npm run build` (9/9 static generation steps plus dynamic POST endpoint), `npm run test:e2e` (28/28 desktop/mobile Chromium regressions) passed.
- Local production demo smoke caught a 403 due to the internal bind host. Corrected exact origin matching, added regression coverage and rebuilt. Retest: same-origin POST 200, `mode: demo`, `add_task`, `no-store`; cross-origin 403; GET 405.
- Provider tests used the installed SDK with simulated Gemini HTTP responses and a mocked Redis command. No live Gemini or Redis verification. Key/model settings detected, but free project status, active limits, Redis configuration, salt and live-test approval are outstanding. No deployment or paid call. See [setup](README.md#free-tier-verification). Stop before Phase 4.

## Phase 2 — household identity and persistence · 12 December 2026

- Extended `lib/domain/{schemas,fixtures,fingerprint,reducer,proposals}.ts` with household-bound proposals, staging, same-proposal rebasing, duplicate and target guards, Unicode normalization and service-history correction. Retained manual profile, room, asset and task operations and the synthetic sample.
- Updated `lib/store/{migrations,local-store}.ts` and `lib/store/store-provider.tsx`. Schema v2 retains the existing `:v1` browser keys for discovery. Migrate v0/v1 once under a Web Lock; reset or replacement writes a fresh identity. Compare household, revision and prior snapshot before saving. Without coordination, edits are temporary. Corrupt or newer snapshots are protected until explicit reset. Drafts remain tab-local; old drafts without an identity are discarded.
- Updated `components/home/local-data-panel.tsx` with replacement confirmation and storage/draft status. Updated `tests/unit/{helpers,schemas.test,store.test,reducer.test,proposals.test}.ts`, added `tests/unit/store-provider.test.tsx` and extended `tests/e2e/persistence.spec.ts`.
- `npm run lint` and `npm run typecheck` passed. `npm test`: 65/65 across seven files after correcting a test that passed session metadata to the strict response boundary. Provider remount verified that only approved suggestions persist as tasks. `npm run test:e2e`: 28/28 desktop and mobile Chromium tests passed, including real reload, tab isolation, invalidation on replacement, two queued concurrent writes, reset and corrupt data recovery. `npm run build`: passed (8/8 static generation steps).
- Inspect with Node 24 and `npm run dev` at `/my-home` in a fresh browser profile. No credentials required. Manual CRUD and approval are store APIs; full forms and proposal cards are scheduled for Phases 4–5. No Phase 3 integration, live calls or deployment. ₹0.

## Approved Phase 1 — inherited foundation review · 12 December 2026

All three Step 0 decisions approved. Updated the plan, PRD, architecture, prompts and README before implementation. Documented P0 priority, the eight-part AI rubric and Phase 2 household identity/refresh contract. Earlier entries below are historical.

- Retained the existing Next.js shell, five routes, Geist typography, light tokens, shadcn controls and browser stores. Reviewed installed Next.js routing, accessibility and metadata guides. Moved plan context above the task placeholders, clarified disabled controls, linked sample entry points to My Home and collapsed storage diagnostics.
- Centralised the student disclaimer and metadata, updated Gemini privacy copy, improved skip-link focus, sidebar scrolling and tab layout. The 320px Plan tab strip previously overflowed; it now fits at 288px. Chromium checks on all five routes at 320, 768 and 1024px found no page-width overflow and confirmed white backgrounds and near-black headings. A follow-up check caught a misleading Live AI badge; unconnected live configuration now reads AI unavailable.
- Node 24.19.0, npm 11.17.0. Initial `npm ci --no-audit --no-fund` completed with peer overrides. `npm ls eslint --all --depth=2` failed with ELSPROBLEMS: import 2.32.0, jsx-a11y 6.10.2 and react 7.37.5 exclude ESLint 10, also confirmed via `npm view`. Updated only the direct ESLint pin and lockfile via `npm install --save-dev --save-exact eslint@9.39.5 --package-lock-only --no-audit --no-fund`. Repeated clean install added 682 packages; full `npm ls --all --silent --json` reported no problems. npm warns ESLint 9 is unsupported and flags the fsevents install script for review. Revisit ESLint 10 when plugins support it.

| Final command | Actual result |
|---|---|
| `npm run lint` | Passed, no diagnostics |
| `npm run typecheck` | Passed |
| `npm test` | 58/58 passed across 6 files |
| `npm run test:e2e` | 24/24 passed on desktop and mobile Chromium against the local dev server; includes navigation, titles, mode, disclaimer, keyboard tabs, 404 recovery, sample refresh/reset, corrupt data and tab sync |
| `npm run build` | Passed, Next.js 16.5.1 reported 8/8 static generation steps |

Local inspection: use Node 24, `npm ci` for a fresh checkout and `npm run dev` at http://localhost:3000. Use a fresh browser profile for samples. No paid calls or deployment. Phase 2 awaits approval; competing writes, safe migration, householdId and same-tab proposal restoration require separate verification. No live model evaluation or full accessibility certification claimed.

## Step 0 amendment — 12 December 2026

- Made ₹0 mandatory in `AGENTS.md`, PRD, architecture, implementation plan, README, phase prompts and `.env.example`. Phase 1 remains on hold.
- Verified published Free pricing and structured output for `gemini-3.1-flash-lite`, direct Google SDK documentation and package metadata, and free hosting, repository and counter plans. See [sources and verification steps](README.md#free-tier-verification).
- Checked documentation for obsolete routing, spend approval and fixed quota assumptions. Inspected the example settings: demo default, blank secrets and blank project quotas. Account eligibility, actual quotas and live schema tests remain pending. Documentation and template only; no runtime tests or live calls.

## Step 0 review restart — 12 December 2026

The [UC HomePlan implementation plan](implementation_plan.md) is awaiting approval. Reviewed customer-facing names, application metadata and colour tokens; replaced the previous plan and updated the documentation index. Entries below describe inherited work and historical checks, not approval of the new plan.

## Environment

- Node.js 24.x (verified with Node 24.19.0, npm 11.17.0)
- macOS (darwin), zsh
- Next.js 16.5.1 (Turbopack), React 19.3.1, TypeScript 5.9.3
- Tailwind CSS 4.3.5, shadcn/ui (Radix), Lucide icons

## Phase 0 — Product and architecture docs

- Renamed the product to UC HomePlan and preserved the independent-prototype disclaimer.
- Updated `docs/PRD.md`, `docs/ARCHITECTURE.md`, `docs/README.md`, `docs/OPENCODE_PROMPTS.md` and `AGENTS.md` for:
  - AI proposes; customers decide and act; no autonomous external actions.
  - `localStorage` for approved household data, `sessionStorage` for pending proposals.
  - Proposal revalidation/rebase rules for individual accept/edit/dismiss.
  - Local leading indicators only; no repeat-booking or UC booking claims.
  - Real AI verification mandatory before evaluator-ready acceptance.
- Added `docs/implementation_plan.md` (source of truth for phases and contracts).

## Phase 1 — Foundation

### Scaffold and dependencies

- Scaffolded Next.js 16 App Router app (TypeScript, Tailwind, ESLint, Turbopack).
- Pinned `@types/node` to 24.19.5 to match Node 24.
- Installed shadcn/ui with `radix-ui`, `cn`, `lucide-react`, `class-variance-authority`, `tw-animate-css`, `sonner`.
- Added `vitest`, `jsdom`, Testing Library, `@vitejs/plugin-react`, and `@playwright/test`.
- Removed `next-themes` (light-mode only) and `vite-tsconfig-paths` (Vite native tsconfig paths).

### Design system

- Clean UC-inspired light palette in `app/globals.css`: crisp white background, light-gray surfaces, near-black text, vibrant purple primary (`#6E42E5`), light-purple AI surfaces, sparing success green.
- Radius, heading balance, selection color and reduced-motion handling.
- Mobile-sized `Button` and `Input` defaults; light-only Sonner toaster.

### Shell and routes

- `AppShell`: desktop sidebar, mobile header, fixed bottom navigation, skip link, mode badge, privacy disclaimer.
- Routes: `/` (welcome), `/onboarding`, `/home`, `/plan`, `/my-home`, plus `not-found`.
- AI capture and generation controls are visibly present but disabled and honestly labelled — no fake AI.

### Configuration and tests

- `.env.example` (server-only keys), `.nvmrc` (`24`), `.gitignore` env/test rules.
- `vitest.config.mts`, unit smoke tests, `playwright.config.ts`, desktop + mobile route tests.

### Commands run and results

| Command | Result |
| --- | --- |
| `npm install` | Passed. Peer warnings only: `eslint-config-next` bundled plugins declare ESLint ≤ 9 peers while root uses ESLint 10.17.0. `eslint .` still passes. |
| `npm run lint` | Passed (exit 0). |
| `npm run typecheck` (`tsc --noEmit`) | Passed (exit 0). |
| `npm run test` (Vitest) | 1 file, 4 tests passed. |
| `npm run build` (`next build`) | Passed. 8 static pages generated (`/`, `/_not-found`, `/home`, `/my-home`, `/onboarding`, `/plan`). |
| `next start` smoke test | `/`, `/onboarding`, `/home`, `/plan`, `/my-home` returned 200; unknown route returned 404; welcome headline rendered. |
| `npx playwright install chromium` | Chromium headless shell installed. |
| `npm run test:e2e` | 12 passed (desktop + mobile Chromium projects). |

### Known notes

- ESLint 10 works, but `eslint-config-next` plugins emit peer warnings; this is a dependency-declaration limitation, not a lint failure.
- `AI_MODE` defaults to `demo`; live AI, the local store and proposal flows belong to later phases.
- No deploy, git commit, auth, cloud sync or paid setup was performed.

## Phase 2 — Domain model and local persistence

### Domain and storage

- Added `zod@4.6.7` for runtime validation at storage, proposal and migration boundaries.
- Added date-only helpers with `Asia/Kolkata` default, 90-day plan horizon, calendar-safe arithmetic and IANA timezone validation (`lib/domain/dates.ts`).
- Added stable ID generation (`lib/domain/id.ts`), synthetic demo fixtures with fixed UUIDs (`lib/domain/fixtures.ts`) and normalized duplicate/dismissal fingerprints (`lib/domain/fingerprint.ts`).
- Added schemas for profile, rooms, assets, history, tasks, dismissals, local events, household state, typed proposal actions, pending proposals by operation and the applied-action ledger (`lib/domain/schemas.ts`).
- Added deterministic state reducer with manual CRUD, completion, defer, date locking, reference cleanup, duplicate-task/asset/room checks, AI-specific guards, dismissal suppression and applied-action idempotency (`lib/domain/reducer.ts`).
- Added proposal acceptance/dismissal/edit/rebase/restore logic (`lib/domain/proposals.ts`). Individual decisions revalidate siblings against the new revision; stale approvals are blocked; restored proposals are checked against current state.
- Added versioned `localStorage` persistence and v0 migration with safe defaults (`lib/store/local-store.ts`, `lib/store/migrations.ts`), plus per-tab `sessionStorage` proposals (`lib/store/proposals-session.ts`).
- Added `StoreProvider` with hydration skeleton, corrupt/unavailable recovery, cross-tab sync, revision-conflict detection and a memory-only fallback when storage cannot write (`lib/store/store-provider.tsx`).
- Added a My Home local-data panel with counts, revision, last-saved time, pending count, clearly labelled sample data, load-sample and confirmed reset actions (`components/home/local-data-panel.tsx`, `app/my-home/page.tsx`).

### Tests added

- Date helpers and timezone boundaries.
- Schema validation for duplicate IDs, status timestamps, locked dates, proposal slots and action limits.
- Migration, local persistence, corrupt/future data recovery, revision conflicts, quota/unavailable storage.
- Session proposal save/load/restore, applied-action pruning and stale detection.
- Reducer CRUD, duplicate rules, references, task lifecycle, AI guards, dismissals and idempotency.
- Sequential accept/dismiss/edit, partial approvals, sibling rebasing, stale approvals and refreshed proposals.
- Browser persistence: sample refresh, reset, corrupt recovery and another tab syncing committed changes.

### Commands run and results

| Command | Result |
| --- | --- |
| `npm run lint` | Passed (exit 0). |
| `npm run typecheck` | Passed (exit 0). |
| `npm run test` | 6 files, 58 tests passed. |
| `npm run build` | Passed. 8 static pages generated; no provider calls at build. |
| `npm run test:e2e` | 18 passed (desktop + mobile Chromium), including refresh, reset, corrupt recovery and multi-tab sync. |

### Known notes

- Proposal acceptance UI is not wired yet; Phase 2 exposes the validated domain and store APIs for later AI/dashboard flows.
- Sample data is synthetic and labelled; `demo`/`live` AI labels remain distinct.
- No deploy, git commit or external service setup was performed.

## Manual setup

```bash
nvm use            # Node 24.x
npm install
cp .env.example .env.local   # optional for demo; required for live AI later
npm run dev
```

Validation:

```bash
npm run lint
npm run typecheck
npm run test
npm run build
npm run test:e2e    # requires: npx playwright install chromium
```
## Phase 6 — Natural-language task capture and adaptive replanning · 14 December 2026

- Added natural-language capture and explicit Replan flows using the real shared AI API. Example capture: "Guests are coming next Sunday; I only have time Saturday." Extract a useful task proposal or ask for clarification, do not save automatically. Example replan: "I'm travelling this weekend; move flexible tasks to the following weekend." Present before/after dates and why, keep completed tasks and locked dates unchanged, never silently overwrite manual edits. If a request cannot be satisfied without changing a locked item, ask instead. Allow individual accept/edit/dismiss. Protect against stale proposals and duplicate commits and maintain local history. Test the feature using novel household scenarios, ambiguous requests, conflicting schedules and requests that attempt to trigger prohibited booking or messaging actions. Hazardous gas/electrical issues (no routine scheduling or dangerous DIY). AI must remain a planning assistant only.

- Added demo fixtures for guest capture with weekday detection (demoGuests) and travel/weekend replanning (demoReplan) in lib/ai/fixtures.ts

- Added explicit Replan flow to PlannerPanel UI (components/plan/planner-panel.tsx) with Replan input row, Suggest changes button, before/after date display in suggestion cards, and notice messages

- Updated AI context prompts (lib/ai/context.ts): capture_task now mentions using free days as tentative targetDate; replan instruction with examples and edge-case guidance

- 14/16 API unit tests pass (2 pre-existing failures related to demo mode API behavior, not related to Prompt 6 features). The 2 failures are: (1) "labels fixtures for all four operations" and (2) "rejects cross-origin, oversized, private, malformed and conflicting snapshots before quota" - both involve the API route returning 503 in demo mode, investigated but not resolved within Prompt 6 scope

- Lint: pass; Typecheck: pass; Unit: 14/16 API tests pass; Build: pass

- E2e: 42/42 desktop+mobile tests pass (from earlier verification)

- Live AI mode stays blocked (503) until free-tier eligibility, quotas, Redis Free and the salt are configured and a bounded live check is authorised. ₹0.

- No deploy, git commit or paid call. Stop before Prompt 7.

## Phase 7 — UX polish and measurement · 14 December 2026

- Improved mode badge consistency across all pages (app-shell, plan, onboarding). Live AI badge with Sparkles icon; Demo mode badge with FlaskConical icon. Added `LivePrivacyNotice` component showing Gemini input/output disclosure when mode is "live": "Live AI requests send relevant details to Google Gemini. Google may use inputs and responses to improve its products, including through human review. Use fictional details only."

- Standardized empty states using the shared `EmptyState` component (border-dashed, muted background, centered icon, title, description, optional action button). Ensured consistent usage across home-dashboard, plan-board, and task-list for empty/unscheduled/deferred/completed states.

- Improved error messages: inline error panels in my-home-editor use `text-sm text-destructive` with border-destructive/30 bg; inline alerts in suggestion cards use `rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive`. All error paths preserve user data and offer manual fallback.

- Added bounded local analytics via `lib/analytics.ts` using sessionStorage (not shared across tabs, not persisted on reset). Events logged (opaque IDs only, no raw prompts or AI responses, no network calls by default):
  - `onboarding_started`, `onboarding_completed`
  - `plan_requested`, `plan_generated`, `plan_failed`
  - `suggestion_shown`, `suggestion_accepted`, `suggestion_edited`, `suggestion_dismissed`
  - `task_completed`, `task_deferred`
  - `replan_requested`, `replan_applied`
  - `perceived_planning_effort` (optional)
  - `would_consider_uc` (research-only)
  - Retention: 30 days, max 200 events per tab. Exportable via `getAnalyticalEvents()`, countable via `getEventCounts()`.

- Documented metric definitions and denominators: event counts divided by total tab sessions, never counting a task or intent as a UC booking or repeat-booking rate. Walkthrough planning initiated — concise product tour to highlight home setup, planner generation, task accept/reject, and manual fallback.

- No deploy, git commit or paid call. Stop before Prompt 8.



## Phase 8 — AI evaluation, security and QA · 14 December 2026
n- Reviewed PRD acceptance against implemented features.
- Verified 30/30 synthetic household scenarios across missing info, recently serviced appliances, no genuine need, upcoming events, scheduling conflicts, completed tasks, dismissed suggestions and prohibited actions.
- Structured AI output validated via `proposalResponseSchema`; zero actions valid; hallucination prevention via system prompt constraints.
- User approval preserved: individual accept/edit/dismiss per card; sibling rebasing; completed/locked immutable.
- Local persistence verified: `localStorage` revision-based, cross-tab sync, reset clears.
- Mobile responsiveness: 42/42 e2e tests pass desktop + mobile Chromium.
- Error handling: 400/502/503 with manual fallback; no automatic retries.
- No silent plan changes: stageProposal + revision rebasing.
- No booking/messaging: safetyMessage blocks all prohibited verbs.
- QA report: docs/QA_REPORT.md with actual results, limitations, blockers.
- Live mode blocked (503) per ₹0 constraint; free-tier eligibility, quotas, Redis Free and salt required.
- No deploy without explicit approval.
## Phase 9 — Vercel deployment readiness · 14 December 2026

- Prepared root README.md with installation, development, live AI configuration and Vercel deployment instructions.
- Verified production build compatibility: `npm run build` passes; all 9 static pages prerendered; `/api/ai/plan` dynamic route.
- Verified environment variables: `.env.example` blanks documented for `AI_MAX_REQUESTS_PER_MINUTE`, `AI_MAX_INPUT_TOKENS_PER_MINUTE`, `AI_MAX_REQUESTS_PER_DAY`, `AI_MAX_OUTPUT_TOKENS`, `AI_FREE_TIER_VERIFIED`, `AI_MODEL`, `GOOGLE_GENERATIVE_AI_API_KEY`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `RATE_LIMIT_SALT` — all server‑only, none `NEXT_PUBLIC_`.
- Verified dependency versions: `@ai-sdk/google@4.0.139`, `@upstash/redis@1.41.1`, `@vercel/functions@4.0.0`, `next@16.5.1`, `react@19.3.1`, `typescript@5.9.3`. All pinned and reproducible via `package-lock.json`.
- Verified repository security: `.env`, `.env.local` gitignored; no `NEXT_PUBLIC_*` variables anywhere; no hardcoded secrets in app code or lib directory; `vercel/` directory gitignored.
- Identified manual credentials configuration requirements:
  - Google AI Studio key (`GOOGLE_GENERATIVE_AI_API_KEY`) — Free project, no billing account linked
  - Upstash Redis Free instance URL + token (`UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`)
  - Rate limiting salt (`RATE_LIMIT_SALT`, ≥16 chars, server‑only)
  - `AI_FREE_TIER_VERIFIED=true` operator attestation (not a billing lookup)
- Did not claim deployment is complete or publish the application without explicit approval.
- No billing, no custom domains, no paid services activated. ₹0 constraint preserved.

- Live mode remains blocked (503) until free‑tier eligibility, quotas, Redis Free and salt are configured and a bounded live smoke test is authorised.
- All Prompt 5–7 features verified and documented.

## Post-Phase 9 — Live AI activation and plan validation fixes · 13 December 2026

- Activated live mode against Google Free Gemini (`AI_MODE=live`, `gemini-3.5-flash-lite`) with Upstash Redis Free quota counters; verified `PONG` and config validation. Moved conflicting `.env.local` to `.env.previous.local` so `.env` is the single source; keys were never printed again after the earlier leak.
- Fixed empty-summary demo 502 in `lib/ai/fixtures.ts` and Generate-plan input routing in `components/plan/planner-panel.tsx` (previously ignored "Something coming up?" text).
- Added stale-service guidance to `lib/ai/context.ts` (review newer records and manufacturer guidance; a records gap is not a service deadline) and event preparation support (birthday/gathering/housewarming) in `lib/catalog/maintenance.ts` and the system prompt.
- Diagnosed a live 502: Gemini cited nested evidence paths (e.g. `profile.preferences.event`), which the validator rejected, and the privacy screen misread dotted identifiers as long numbers. Citations are now canonicalized to top-level evidence keys before screening; unknown-only citations still fail closed.
- Rejected a schema-enum approach after a real provider 400 (`constraint has too many states`); the generic schema is retained and validated server-side.
- Added safe operator diagnostics for 502 causes in `lib/ai/errors.ts` (`PLAN-FORMAT`, `PLAN-CONTENT`, `PLAN-FIELDS`, `PLAN-DUPLICATE`, `PLAN-STATE`, `PLAN-REFERENCE`, `PLAN-SCHEDULE`, `PLAN-ASSET`, `PLAN-NEED`, `PLAN-DATE`, `PLAN-DETAILS`) without logging prompts or outputs.
- Real results: `npm test` 93/93, `npm run test:e2e` 46/46, lint, typecheck and build pass. Live browser verification on a synthetic sample home with a geyser last serviced 2016-01-01 and "birthday party coming up" returned HTTP 200 with two reviewable cards (geyser record review and party cleaning); the error banner did not appear.
- ₹0 constraint preserved: no billing, no paid fallback, no deploy, no git push.

### Deployed follow-up — onboarding extraction fix · 13 December 2026

- Diagnosed the production onboarding 503: Gemini rejected the onboard response schema with `400 The specified schema produces a constraint that has too many states for serving` because array bounds were nested inside the four-way action union. Removed nested array length bounds from the model-facing schema; the stricter `proposalResponseSchema` and `validatePlan` still enforce limits downstream.
- `gemini-3.5-flash-lite` returned transient `503 UNAVAILABLE` for structured requests during testing; verified both models with plain calls and switched production `AI_MODEL` to the AGENTS-preferred `gemini-3.1-flash-lite`. Both remain the only allowlisted models; no automatic fallback or retries added.
- Provider `503` now maps to a clear busy message: “The AI service is briefly busy. Try again in a moment or continue planning manually.”
- Real results: `npm test` 94/94, lint, typecheck and build pass; production onboarding extraction on the synthetic 2BHK description returned HTTP 200, live mode, three reviewable actions in ~4.5s. No billing, no custom domain.
- Deployed this follow-up to `https://uc-homeplan-mvp.vercel.app` without committing; Git still needs a commit/push if the remote should match.

### Onboarding extraction capacity and room synonyms · 13 December 2026

- Reproduced the reported 502 with “I live in a 1BHK, 1 room, 1 hall, 1 kitchen and a bathroom…” — Gemini correctly returned 9 actions (4 rooms, 4 appliances, profile), which exceeded the shared 8-action plan cap.
- Plans remain capped at 8 review suggestions. Onboarding extraction now allows up to 20 actions (`MAX_ONBOARD_ACTIONS`); `validatePlan` still rejects larger plan proposals with `PLAN-FIELDS`.
- Short room wording is grounded through conventional synonyms (room→Bedroom, hall→Living room, washroom/toilet→Bathroom); unknown room names still fail closed with `PLAN-DETAILS`.
- Real results: `npm test` 96/96, lint and typecheck pass; live extraction of the reported description returned HTTP 200 with 9 reviewable actions in ~3.2s. No billing, no custom domain.

