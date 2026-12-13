# UC HomePlan — OpenCode build pack

UC HomePlan is an independent student prototype for an AI-native household maintenance planner, not an official Urban Company service.

## Start here
1. Follow the [approved implementation plan](implementation_plan.md). The inherited foundation review is authorised; each subsequent phase needs separate approval.
2. Read [repository instructions](../AGENTS.md), [product requirements](PRD.md) and [architecture](ARCHITECTURE.md). See the [build log](BUILD_LOG.md) for historical results.
3. After approval, follow [the phase prompts](OPENCODE_PROMPTS.md) one at a time. Verify inherited work before extending it. Keep the research pipeline separate.
4. Use Node 24.x and npm. Keep `AI_MODE=demo` for labelled fixtures without credentials. Never paste credentials into a coding prompt.
5. Follow Prompt 9 for deployment readiness only. GitHub Free, Vercel Hobby (non-commercial, default `.vercel.app` URL) and Upstash Redis Free only. Keep CI within included limits or run locally.

## Free-tier verification

**₹0 is mandatory.** No billing activation, payment methods, purchased credits, subscriptions, overages, paid trials, custom domains, authentication services or paid databases. Stop if setup requires payment. The following are prerequisites for live inference.

1. Public documentation reviewed 12 December 2026: [Gemini 3.1 Flash-Lite](https://ai.google.dev/gemini-api/docs/models/gemini-3.1-flash-lite) lists free standard input/output and structured outputs. The [direct Google provider](https://ai-sdk.dev/providers/ai-sdk-providers/google) supports object generation. Published [ai 7.1.5](https://registry.npmjs.org/ai/7.1.5) and [@ai-sdk/google 4.0.139](https://registry.npmjs.org/@ai-sdk%2fgoogle/4.0.139) metadata supports Node 24 and Zod 4.6.7. Recheck before integration; test the installed SDK and actual schemas separately.
2. Check [Google terms](https://ai.google.dev/gemini-api/terms), including developer-purpose, age and region restrictions. No live use where access may include minors or where paid access is required (including API clients offered in the EEA, Switzerland or UK). If eligibility is unclear, keep live disabled.
3. Verify a dedicated [AI Studio project](https://aistudio.google.com/projects) shows Free with no billing account linked. Use its [free key](https://aistudio.google.com/apikey) as `GOOGLE_GENERATIVE_AI_API_KEY` only in ignored `.env.local` or scoped server settings. Never commit keys. Set `AI_MODEL` only to an explicitly verified free model. Reverify on key, model or tier changes.
4. Check [active model quotas](https://aistudio.google.com/rate-limit) and [quota rules](https://ai.google.dev/gemini-api/docs/rate-limits). Fill the blank server limits in [`.env.example`](../.env.example) **in your private copy** below project RPM, input TPM and RPD allowances, leaving headroom. Reduce the output cap if necessary. Quotas vary; project-specific values and live verification are pending.
5. Verify [Upstash Redis Free](https://upstash.com/pricing/redis) and configure expiring quota counters only. Stay within included commands, storage and bandwidth. Confirm [Vercel Hobby](https://vercel.com/docs/plans/hobby) and [GitHub Free](https://docs.github.com/en/get-started/learning-about-github/githubs-plans) limits. No paid upgrades. Enable live only after all checks and guards pass. If quota runs out, explain the free limit, preserve work and offer manual planning. No automatic retries, model switching or fallback.

**Privacy:** Google may use free-tier requests and responses to improve products, including human review. Disclose this before sending. Never transmit personal, confidential or private research information. Use synthetic household data exclusively for testing and evaluation.

## Phase 3 API

Use Node 24, `npm ci`, then `AI_MODE=demo npm run dev` for explicitly labelled fixtures. No credentials are needed. Test with `npm test -- tests/api/plan.test.ts` (synthetic requests, mocked Google transport and Redis). The onboarding and planner controls are connected in later phases.

- After disclosure and explicit user submission, call `buildPlanRequest(state, operation, userInput)` from `lib/ai/schemas.ts` before sending a same-origin JSON POST to `/api/ai/plan`. Use only fictional details; pattern screening cannot recognise every identifier. On failure, keep the input local. The helper omits analytics and prior generated explanations. Requests over 32 KiB are rejected.
- Operations: `onboard` (demo example: “One AC”), `generate_plan` (guest event), `capture_task` (“Guests arriving”), `replan` (“Move one week later”, with a flexible dated task). Demo is a limited fixture adapter. Live uses direct structured Gemini generation. `mode` is assigned by the server. An empty `actions` array may carry clarification questions or a valid no-need result.
- Display the returned `ProposalResponse` for review. Pass it to `stageProposal` for per-tab drafts only. Show `previousTargetDate` → `patch.targetDate` on schedule proposals. Explicit approval still requires the current household and revision. Errors never commit changes. Keep manual controls available; no automatic retry on 429 or provider failure.
- Live: after the checklist above, set server variables from `.env.example` in your private environment. `AI_FREE_TIER_VERIFIED=true` is an **operator attestation**, not a billing lookup. Leave it false if uncertain. Set `AI_MODE=live` only for authorised testing. Rebuild after configuration changes so prerendered mode labels match the server. Choose `gemini-3.1-flash-lite` or [`gemini-3.5-flash-lite`](https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite) according to the verified project quotas. There is no automatic switching.
- Share one Upstash Free instance across all environments using the project. Use a random `RATE_LIMIT_SALT` of at least 16 characters. Operator caps may only lower the application ceilings (60 RPM, 500 RPD, 1,000,000 input TPM, 2,500 output tokens); these are **not** Google allowances. Reserve serialized UTF-8 request bytes plus 512 as a conservative token estimate. Count current and previous minute buckets, daily Pacific time and a five-request client throttle. Recheck actual project usage and Redis commands before testing.

## Design decisions
- Device-local storage for the MVP; no accounts, cloud database or cross-device sync. Approved household data (profile, tasks, history) lives in versioned localStorage; pending AI proposals live in per-tab sessionStorage and are revalidated against current state before approval.
- Next.js App Router + strict TypeScript + Tailwind + shadcn/ui + Lucide + Vercel AI SDK + Zod, on Node.js 24.x. Direct Gemini via `@ai-sdk/google` with a server-configured model; no multi-agent system or vector DB.
- User-initiated AI requests only, with proposed changes reviewed before committing. No messages, booking, notifications, payments, discounts or external task execution.
- Clearly labelled fixture demo mode and live AI mode. Never silently substitute fake AI results.

## Official references (verify against installed versions)
- OpenCode instructions: https://opencode.ai/docs/instructions/
- OpenCode agents: https://opencode.ai/docs/agents/
- Structured outputs: https://ai-sdk.dev/docs/ai-sdk-core/generating-structured-data
- Direct Google provider: https://ai-sdk.dev/providers/ai-sdk-providers/google
- Vercel: https://vercel.com/docs/frameworks/full-stack/nextjs
- Environment variables: https://vercel.com/docs/environment-variables
- Rate limiting: https://upstash.com/docs/redis/sdks/ratelimit-ts/overview
