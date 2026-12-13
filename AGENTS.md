# UC HomePlan repository instructions
Read docs/PRD.md and docs/ARCHITECTURE.md before changes. Follow the requested phase in docs/OPENCODE_PROMPTS.md. If docs disagree, these constraints take precedence.

## Mandatory ₹0 budget — every phase, including testing and hosting

- GitHub Free, Vercel Hobby (non-commercial, default `.vercel.app` URL) and Upstash Redis Free for expiring quota counters only. Never activate billing, add payment methods, purchase credits, rely on trials, enable overages, upgrade plans or introduce subscriptions, paid services or custom domains.
- Retain Vercel AI SDK; use `@ai-sdk/google` directly with a Google AI Studio key from an unbilled Free project. Prefer `AI_MODEL=gemini-3.1-flash-lite`. Only allow verified free models supporting structured output. Verify official terms, project eligibility, active quotas and SDK compatibility before integration and on changes. No automatic retries, provider/model fallback or paid features.
- Default to labelled demo. Block live requests if free eligibility or request/token limits are unverified, exhausted or unenforceable. Explain quota exhaustion and keep manual planning usable. Preserve all four AI workflows and approval safeguards.
- Disclose before live submission that Google may use free-tier inputs and outputs to improve its products, including human review. Never transmit PII, confidential data or private research responses. Screen input and household context before transmission and again server-side; block uncertain submissions. Use only synthetic data for tests and evaluations.

## Product and engineering rules

- UC HomePlan is an independent student product prototype, not an official Urban Company service. Mobile first, accessible, calm, useful when no service is needed. Preserve the independent-prototype disclaimer wherever the product is described or branded.
- AI is central to household understanding, contextual recommendations, natural-language task capture and adaptive replanning. It may return zero suggestions when no genuine need exists. Never invent maintenance requirements, service dates, technical deadlines, availability, costs or safety diagnoses; missing information stays unknown, and suggestions must carry source/assumption disclosure. For urgent hazards, suggest appropriate qualified help rather than DIY repair instructions.
- AI proposes; customers decide and act. AI never books, messages, contacts anyone, sends notifications, executes services, makes purchases, changes prices, offers discounts, or manages professionals. No autonomous external actions.
- AI does not commit household/profile/task changes. Only explicit customer approval or manual editing commits changes. No destructive AI operations. Retain user edits and completed tasks. Accepting, editing or dismissing one suggestion must not unnecessarily invalidate the other suggestions in the same proposal; revalidate and safely rebase remaining actions against the new revision. Continue to block genuinely stale or conflicting proposals and never execute a duplicate action.
- Use strict TypeScript, schema validation at trust boundaries, server-only secrets, accessible semantic components and deterministic domain utilities. Do not expose secrets in NEXT_PUBLIC_* variables. Do not log or store raw household prompts or AI outputs in analytics or production logs. Never upload original research files or personal survey responses.
- Use shadcn/ui, Tailwind CSS and Lucide icons. Support Node.js 24.x. Maintain a clean, premium, mobile-first, Urban Company-inspired light-mode design without official branding claims or trademark use.
- Store approved household data (profile, tasks, maintenance history, dismissals, events) in versioned localStorage. Store pending AI proposals in sessionStorage and validate restored proposals against current household state before approval. No auth services, cloud sync or household database. Browser-local data does not sync and can be erased.
- Disclose that approved household data is stored locally while relevant context is transmitted to the AI provider during live AI operations. Collect and transmit only necessary information. Track local leading indicators only (suggestion acceptance, modification, dismissal, task completion, replanning, perceived planning effort, intent to consider UC); never present them as measured repeat-booking rates or UC bookings.
- Live mode uses a real provider. Demo fixtures are explicitly labelled; never silently fall back to fake AI after a live error. No external actions, tools or unrestricted network calls from the model. Real AI verification is mandatory before final evaluator-ready acceptance; mocked tests alone are insufficient.
- Inspect existing files and dependencies first; avoid overwriting unrelated work. Pin compatible versions with a reproducible lockfile and match @types/node to the Node 24 runtime. Prefer current official docs and verify installed SDK signatures. No deploy, git push or destructive command without the user's instruction.
- After each phase run relevant tests, lint, typecheck and build where feasible. Fix failures before proceeding. Report files changed, commands run, real results, unresolved blockers and manual setup; never claim an unrun test passed.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
