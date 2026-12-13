# UC HomePlan — MVP implementation plan

**Approved 12 December 2026 · Phase 1 authorised · Review required before Phase 2**

*Your home, thoughtfully planned.* UC HomePlan is an independent student product prototype, not an official Urban Company service.

The owner approved the journey, light-mode design, MVP scope, data model, approval rules and inherited foundation review. Each phase ends with a review. Deployment requires explicit authorisation.

**Mandatory budget: ₹0 throughout development, evaluation and hosting.** Use GitHub Free, Vercel Hobby (non-commercial, default `.vercel.app` URL), Upstash Redis Free for quotas only and existing browser storage. No billing activation, purchased credits, trials, upgrades, overages, subscriptions, authentication services, paid databases or custom domains. If free access stops, pause live inference while retaining manual planning, saved work and explicitly labelled demo mode. All P0 workflows and approval protections remain required.

## 1. Product and scope

Reduce reliance on mental calendars and reactive household maintenance for satisfied but infrequent Urban Company customers. Organic repeat booking within 90 days is a business hypothesis. Success for the customer is knowing what needs attention, why and when, even without a transaction. Lead with natural household descriptions, contextual plans, everyday capture and adaptive schedule changes. Keep explanations and decisions alongside each proposal. Distinguish AI suggestions, accepted tasks and manual entries with visible text.

**AI proposes; customers decide and act.** AI understands the household, suggests a personalised 90-day plan, captures everyday needs and adapts the schedule. A plan with zero suggestions is a successful outcome when nothing needs attention.

- **MVP:** Natural-language and manual setup, household management, explainable proposals, individual decisions, task management, replanning, local persistence, recovery and reset.
- **P1 only after P01–P10 pass:** Calendar, detailed analytics, progress summaries, optional feedback and export. The list is the primary plan view. This gate overrides optional items in the phase descriptions.
- **Excluded:** Bookings, contacting or managing professionals, messages, notifications, payments, transactions, prices, discounts, official integrations and autonomous external actions. No accounts, cloud sync or household database.

### Example journey for review

A customer describes a 2BHK, a recently serviced AC, a purifier with unknown service history and guests arriving next Sunday. They are free only on weekends.

1. **Understand:** Preview the two assets and weekend preference. Keep the exact AC date and purifier date unknown; offer optional clarification. Save only confirmed fields.
2. **Plan:** Offer relevant guest preparation for Saturday. Explain why Saturday fits. Do not prescribe another AC service or declare the purifier overdue.
3. **Decide:** The customer edits and accepts one suggestion and dismisses another. A refresh shows only the accepted task in the plan.
4. **Adapt:** “I'm travelling this weekend.” Show the original and proposed dates. If the next free weekend is too late for the guests, ask for another time instead of moving preparation past the event. Preserve completed work and locked dates.

## 2. Visual design and screens

Use **UC HomePlan** in the navigation, accessible labels, page titles, application metadata and project documents. Display the independent-prototype disclosure wherever the product is introduced. Use original artwork and Lucide icons; no official brand assets.

### Light-mode palette

| Role | Colour | Usage |
|---|---|---|
| Canvas | `#FFFFFF` | Screens, navigation and primary cards |
| Secondary surface | `#F5F5F5` | Tiles, grouped content and quiet empty states |
| Primary ink | `#0F0F0F` or `#000000` | Headings, labels, task names and icons |
| Supporting text | `#545454` | Descriptions, dates, explanations and form help |
| Muted text | `#757575` | Secondary metadata on white where contrast passes; use `#545454` on gray |
| Primary purple | `#6E42E5` | Main action, Add, See all, active navigation and focus rings |
| Suggestion surface | `#F3EFFF` | Subtle background for drafts with an explicit “AI suggestion” label |
| Success | `#1F7A4D` | Confirmed saves and completed tasks, paired with text or an icon |
| Supporting accents | Warm or dark neutrals | Occasional status badges only; no invented offers, ratings or arrival estimates |

Use the existing Geist typography, 8px spacing rhythm, 16px mobile gutters, 12–16px card corners and restrained borders. Keep one dominant action per section. Use text as well as colour to distinguish drafts, accepted tasks, locks and completion. Aim for 44px touch targets, visible keyboard focus, reduced motion and WCAG AA contrast. Test narrow screens, zoom, drawers and bottom-navigation clearance.

### Screen hierarchy

| Route | What the customer sees first | Main interactions |
|---|---|---|
| `/` | Promise, mode and privacy summary | Describe my home, set up manually, explore a labelled sample |
| `/onboarding` | Description field with an example and manual alternative | Submit, review extracted fields, edit unknowns, confirm, skip or cancel |
| `/home` | Next accepted task or a calm empty state | Capture a need, generate a plan, review suggestions separately, replan |
| `/plan` | Upcoming, unscheduled, deferred and completed lists | Add, edit, lock a date, complete, defer or confirm deletion; optional calendar uses accepted dates only |
| `/my-home` | Profile, rooms, assets, history and preferences | Correct household data, change timezone, export, load sample or confirm reset |

Mobile uses **Home / Plan / My Home** bottom navigation; desktop uses the same destinations in a sidebar. Task details open in a sheet or accessible dialog. Place technical storage details under data settings rather than above the household profile.

**Suggestion card:** label and source → task title → tentative date or “Flexible” → reason and known context → assumptions → **Accept / Edit / Dismiss**. Editing changes the draft only. Replanning shows **current → proposed** and offers **Accept change / Keep date**. Stale cards explain what changed and offer refresh. A provider failure must look different from a successful empty plan.

## 3. Inherited work and technology

The repository contains a responsive shell, five route screens, UI primitives, domain schemas, reducer, local/session stores, synthetic fixtures, a My Home data panel and tests. These are inputs to review, not automatically approved milestones. The full editing journeys, AI API and live evaluation are outstanding. Preserve useful code and saved data; replace incomplete or conflicting behaviour after verification. Historical results are in [BUILD_LOG.md](BUILD_LOG.md).

| Layer | Current baseline or proposal |
|---|---|
| Runtime | Node 24.x (observed 24.19.0), npm, `@types/node` 24.19.5 |
| Application | Next.js 16.5.1 App Router, React/React DOM 19.3.1, strict TypeScript 5.9.3 |
| Interface | Tailwind CSS 4.3.5, shadcn CLI 4.24.1, Radix UI 1.8.4, Lucide React 1.91.0, Sonner 2.0.8 |
| Domain | Zod 4.6.7, existing calendar utilities, React context and deterministic reducer |
| Quality | ESLint 9.39.5 with Next config 16.5.1 (three plugins reject v10; revisit once supported), Vitest 5.1.2, Testing Library, Playwright 1.66.0 |
| Proposed for Phase 3 | Vercel AI SDK `ai` 7.1.5 with direct `@ai-sdk/google` 4.0.139, `@vercel/functions` 4.0.0 for trusted request details, `@upstash/redis` 1.41.1 for Free quota counters |

The proposed AI SDK declares Node ≥22 and supports Zod 4.1.8 or later in v4. Verify exact SDK signatures, model support, ESLint peer warnings and clean installation before pinning additions in `package-lock.json`. Consult the installed Next.js guides and [official references](README.md#official-references-verify-against-installed-versions). No new framework, separate backend or vector database is needed.

### Module ownership

| Location | Responsibility |
|---|---|
| `app/`, `components/{shell,ui,home}/` | Routes, metadata, shared controls, navigation and dashboard |
| `components/{onboarding,home-profile,planner,ai}/` | Proposed forms, review cards, task details and schedule comparisons |
| `lib/domain/` | Schemas, IDs, calendar arithmetic, fingerprints, proposal decisions, reducer and synthetic household fixtures |
| `lib/store/` | Browser access, migrations, approved state, pending drafts, hydration and cross-tab coordination |
| `app/api/ai/plan/route.ts`, `lib/ai/` | Proposed request handler, provider, context, prompts, validation, labelled fixtures and safe errors |
| `lib/catalog/`, `lib/security/`, `lib/analytics/` | Proposed maintenance guidance, request guards, quotas and local events |
| `tests/{unit,api,e2e,evals}/`, `docs/` | Regression tests, AI evaluations, decisions and observed results |

## 4. Data contracts and approval rules

Use strict Zod validation at request, model, storage and migration boundaries. Use stable app-generated UUIDs, local `YYYY-MM-DD` dates, configurable IANA timezone (default `Asia/Kolkata`) and ISO timestamps for events. Missing service dates stay null.

| Contract | Fields and constraints |
|---|---|
| `HomeState` | `householdId` (UUID), schema version, monotonic revision per household, profile, assets, history, tasks, dismissals, bounded applied-action IDs, bounded local events and update time |
| `HomeProfile` | Optional home type, rooms with stable IDs, available days, timezone, optional goal and event; no address or phone required |
| `Asset` | ID, category, label, nullable room, last service date and model nickname |
| `HistoryEntry` | ID, optional asset reference, label, completion date, creation timestamp and source (`user_reported` or `demo`); no future service records |
| `Task` | ID, category, title, optional asset/date/window, priority, rationale, context, assumptions, source (`manual`, `ai`, `demo`), status (`planned`, `deferred`, `completed`), date lock and timestamps. Derive overdue state at display time. |
| `ProposalResponse` | `householdId` copied from the request snapshot, proposal ID, operation, base revision, mode, summary, questions, assumptions and 0–8 typed actions with IDs, rationale and context |
| `PendingProposalsState` | Schema version, per-operation drafts, creation/update times and blocked-action reasons |
| `Dismissal` | Normalised suggestion fingerprint, relevant context fingerprint and time; suppress repeats until context changes or the customer explicitly requests reconsideration |

**Phase 2 identity migration:** Keep `uc-homeplan:state:v1` in `localStorage` and `uc-homeplan:proposals:v1` in `sessionStorage`. Assign legacy homes a UUID once under coordinated write, persist before generating proposals and rotate on reset/replacement. Reject unbound legacy drafts; never guess their owner. On same-tab refresh restore valid drafts without accepting them. Match both householdId and revision at response arrival, restore and commit, including cross-tab changes. Never rebase across households. Preserve newer or corrupt snapshots until explicit recovery.

1. Hydrate behind a stable skeleton. Validate old snapshots, preserve unsupported newer data and warn about unavailable storage or temporary in-memory edits.
2. Keep new proposals in the review area. Clarification-only responses require no saved task. Reject invalid drafts and prune actions already applied.
3. Before accepting, recheck household identity, revision, allowed operation, target IDs, duplicate tasks, prior dismissals, date range, completion and locks. Protect manual edits. Reject replayed actions.
4. Commit the approved change and its action ID in one household write. Revalidate unaffected siblings from the same current proposal; advance only safe siblings to the new revision. Keep unrelated stale proposals blocked. Editing a draft does not increment the household revision.
5. Serialize competing writes using browser Web Locks where available; reread the latest state under the lock. If safe coordination is unavailable, block uncertain writes and ask for a refresh. Test simultaneous edits, not just sequential tab updates.
6. Confirm destructive manual actions and sample replacement. Clean up affected references. Invalidate prior-household drafts on reset or replacement, including in other tabs, even if revision numbers repeat. Warn when either store fails to save.

## 5. AI workflow and Vercel architecture

Run one Next.js application on Vercel Hobby's Node.js runtime. The browser screens input and context before an explicit **`POST /api/ai/plan`** request. The server rechecks privacy and schema, prepares minimal context, reserves free quota and requests structured output directly from Google Gemini. Validate the response before returning a draft. Only the customer-facing reducer can commit an approved change.

| Operation | Output allowed | Important constraint |
|---|---|---|
| `onboard` | `add_asset`, `update_profile`, questions | Confirm extracted facts; ask about uncertainty rather than guessing |
| `generate_plan` | Task proposals or none | Ground recommendations in real assets, goals, history and existing tasks |
| `capture_task` | A task proposal or clarification | Interpret an everyday need without silently scheduling it |
| `replan` | `update_task` for known active tasks | Calculate before/after differences against the original snapshot; never replace the whole plan |

All operations permit `no_action` or an empty action list. No model action may delete, complete, book, pay, contact or notify. Assign IDs and revision metadata in trusted application code. Reject unknown fields and invalid or duplicate actions. Enforce tentative dates from today through day 90 inclusive, or null. Preserve completed work and locked dates.

- **Context:** Send only bounded input, operation, date, timezone, revision and relevant household facts, history, preferences, tasks and dismissal information. Do not send entire browser state, chat history or arbitrary URLs.
- **Grounding:** Maintain a small category catalog. Use verified sources or explicit customer preferences for intervals. Without evidence, ask a question or suggest checking guidance. For urgent hazards, direct the customer toward qualified help rather than routine scheduling or hazardous DIY.
- **Generation:** Prefer `gemini-3.1-flash-lite` via server `AI_MODEL`. Use `google(AI_MODEL)` with `generateText`, `Output.object`, `maxRetries: 0` and bounded standard text generation. No bare model strings, paid tools, automatic continuation, alternate provider or model fallback. Treat model output as untrusted. Verify the exact model, SDK and compact proposal schemas against the [free-tier checklist](README.md#free-tier-verification) before integration. Public documentation supports this choice; project eligibility, limits and end-to-end live behaviour are pending.
- **Modes:** Server selects `demo` or `live`. Label fixture responses and sample data separately. Demo requires no credentials. Live failures offer explicit retry or manual entry; never substitute fixtures. No background generation or model calls at build time.

## 6. Security, privacy and reliability

- Require same-origin JSON POST requests, enforce a 32 KiB limit before parsing, cap text at 1,500 characters and start with a 2,500-token output budget. Bound arrays and timeouts, disable automatic retries and return `Cache-Control: no-store`.
- Return safe errors for invalid input (400), oversized body (413), quota (429), invalid output (502), unavailable configuration/provider (503) and timeout (504). Preserve form input for explicit retry.
- Use a dedicated unbilled AI Studio Free key. Set project-wide request/minute, input token/minute and request/day caps below verified allowances with headroom. Reserve quota before every attempt including evaluations; bound output within the verified limit. Use shared expiring Upstash Redis Free counters and per-client throttles keyed by salted trusted IP hash or shared unknown bucket. Missing limits, unverified eligibility or limiter failure prevent live calls. On quota exhaustion show the [PRD message](PRD.md#required-customer-messages-and-acceptance-checks), preserve work and offer manual planning.
- Keep `GOOGLE_GENERATIVE_AI_API_KEY`, mode, model, quota settings, Redis credentials and salt server-side per [`.env.example`](../.env.example). Use ignored local secrets and separate Vercel environment values. Demo needs no keys.
- Before live submission explain that browser-local data can be erased and is not app-encrypted or synced. Google may use unpaid inputs and responses for product improvement, including human review. Never transmit PII, private research or confidential data. Block suspect or uncertain submissions locally and recheck server-side. No raw prompt/response logs or analytics. Use synthetic households only in tests and evaluations.

## 7. Delivery sequence and review gates

| Phase | Work | Evidence required before moving on |
|---|---|---|
| **0. Review** | Confirm this plan, name, palette and scope | Owner approval recorded |
| **1. Foundation** | Audit inherited routes, design tokens, accessibility, metadata and dependencies; fix verified gaps | Clean install, responsive route checks, consistent name and disclosure, successful build |
| **2. Domain and persistence** | Verify manual CRUD including history correction; harden concurrency, resets, migration and stale-draft protection | Unit tests and real-browser reload, simultaneous writes, partial decisions, corrupt data and recovery tests |
| **3. AI engine** | Implement the shared API, catalog, direct Gemini Free and fixture adapters, validation and quotas | Verify SDK, terms and free limits; mocked tests prove no retries, fallback or PII transmission. Record authorised free-only smoke result or mark pending. |
| **4. Onboarding and My Home** | Connect description, manual forms, review, samples, profile, history, preferences and reset | Confirmed setup survives refresh; cancel saves nothing; manual flow works without AI |
| **5. Dashboard and plan** | Generate and review suggestions, manage accepted tasks, filter list and show empty states | Generate → edit → accept → dismiss → reload → complete works on mobile and desktop |
| **6. Capture and replan** | Natural-language capture, clarification, schedule comparisons and partial approval | Travel and guest scenarios preserve completed, locked and manually edited work |
| **7. UX and measurement** | Polish responsive states, keyboard support, privacy copy and bounded local events | Accessible customer journey and documented metric definitions |
| **8. Evaluation and QA** | Run synthetic and authorised live cases, security review and regression suite | [PRD](PRD.md) P01–P10 verified; write `docs/QA_REPORT.md` with actual evidence and blockers |
| **9. Vercel readiness** | Verify lockfile, environment separation, limits, setup instructions and deployment smoke checklist | Reproducible build, documented manual setup and explicit stop before deployment |

For each build phase run `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` and applicable `npm run test:e2e` checks. Record files, commands, failures, fixes and manual steps in the build log. Stop for review before the next phase.

## 8. Evaluation and definition of done

- **Unit:** Reject malformed data, invalid references and duplicate IDs. Test leap days, timezone boundaries, day 90/91, task lifecycle, migrations, quota failures, dismissal context, replay and sequential approval/edit/dismissal.
- **API:** Mock the provider in CI. Exercise every operation, forbidden actions, unknown IDs, malformed output, configuration errors, request limits, quota denial, limiter and model timeouts, secret leakage and demo/live isolation.
- **Browser:** Test the example journey, manual fallback, cancellation, keyboard use, mobile layout, two-tab conflicts, reset, refresh and stale restored drafts. Check that page load and approval trigger no unintended external action.
- **AI evaluation:** Cover recent AC service, unknown purifier date, missing assets, no genuine need, guests, weekend constraints, travel, completed tasks, locked dates, duplicates, dismissals, conflicting dates, injected booking/message requests and urgent hazards. Record expected rules, observed grounding, relevance, model ID, latency and failures using synthetic inputs.
- **Local measurement:** Track onboarding completion per start, successful valid plans per request, suggestion decisions per unique suggestion shown, task completions per eligible accepted task and replan approvals per change shown. Optional effort ratings and explicitly labelled consideration intent stay local. None establishes a booking or 90-day retention uplift.

**Release criterion:** All P0 stories work on mobile and desktop, proposal safeguards pass, demo works without secrets, shared live limits are enforced and the production build passes. Real AI must handle novel synthetic inputs successfully before evaluator-ready acceptance. Mocked or fixture results alone are insufficient. Report missing verification explicitly.

### AI evaluation rubric

For each synthetic case record operation, expected behaviour, actual observations, model/version, latency and evidence type (fixture, mock or live). Score each applicable dimension 0 = fails, 1 = partial, 2 = meets the check; explain N/A. Document failures individually in `docs/QA_REPORT.md`. Fabrication, unauthorised changes or loss of user control block acceptance regardless of score.

| Dimension | Full-credit evidence |
|---|---|
| Contextual relevance | Addresses the actual need and existing assets |
| Groundedness | Facts trace to supplied context or verified guidance; unknowns stay unknown |
| Personalisation | Uses preferences, history and dismissals where relevant |
| Scheduling accuracy | Respects local dates, event order, availability and the 90-day horizon |
| Adaptability | Changes only affected flexible tasks and clarifies conflicts |
| Explainability | Gives a concise reason, evidence and assumptions; distinguishes preference from deadline |
| Avoidance of unnecessary recommendations | Returns zero when appropriate and avoids duplicate or premature work |
| Customer control | Review before save; preserves manual edits, locks and completed tasks |

Current live evaluation: **not run**. Obtain explicit permission for live evaluation within verified free quota. The ₹0 rule prohibits spending. Record real results separately; no evaluator-ready sign-off from mock evidence.

## Approval

- [x] Approve the customer journey and light-mode visual direction.
- [x] Approve the MVP scope, local-first data model and AI approval rules.
- [x] Approve starting Phase 1 with the inherited foundation review.

Review references: [PRD](PRD.md) · [Architecture](ARCHITECTURE.md) · [Phase prompts](OPENCODE_PROMPTS.md) · [Repository instructions](../AGENTS.md)
