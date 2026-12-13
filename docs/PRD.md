# UC HomePlan — MVP product requirements

## Product framing
Reduce dependence on mental calendars and reactive maintenance. Organic 90-day repeat booking is a hypothesis; a useful decision to do nothing is valuable independently of any transaction. Centre the interface on understanding, contextual planning, capture and replanning. Clearly label suggested, accepted and manual work. Apply the [eight-dimension evaluation rubric](implementation_plan.md#ai-evaluation-rubric) to actual observations.
Tagline: Your home, thoughtfully planned.
Business metric: Share of customers who book another service within 90 days of a completed booking. Primary outcome: recognise and organise genuine household maintenance needs in time; secondary outcome: consider UC when a need arises. Target: satisfied but infrequent customers who independently plan household maintenance using memory, routines or reactive approaches. Selected discovery opportunities A01 and A02. Earlier survey analysis suggests satisfaction alone is insufficient for timely rebooking; absence of a real need is not a product failure. Planner adoption, latent needs and retention impact are hypotheses, not demonstrated causal effects.

## Mandatory ₹0 budget
The non-commercial student prototype must cost ₹0 to develop, test, evaluate and host. Use GitHub Free, Vercel Hobby with its default URL, Upstash Redis Free for quota counters only, localStorage for approved data and sessionStorage for drafts. No billing activation, credits, paid fallback, overages, subscriptions, authentication services, hosted household database or custom domains.

Keep all four AI workflows and individual customer approval. Use the Vercel AI SDK with direct `@ai-sdk/google` and an unbilled Google AI Studio Free key. Prefer `gemini-3.1-flash-lite` via server `AI_MODEL` after checking eligibility, structured output, SDK support and active free quotas. Limit requests and tokens within those quotas. No automatic retries or provider/model switching. Demo is always explicitly labelled and never substituted for live results.

## Branding and design direction
Use the product name **UC HomePlan** consistently across the application, documentation and metadata. It is an independent student product prototype, not an official Urban Company service, and must retain that disclaimer wherever the product is described or branded. The visual direction is clean, premium, mobile-first and Urban Company-inspired in light mode (crisp white background, light-gray surfaces, near-black text with medium-gray support text, vibrant purple primary accent, sparing green for positive status, accessible contrast, generous spacing, softly rounded cards). No official Urban Company logos, trademarks, fonts or brand assets may be used. AI is responsible for household understanding, contextual recommendations, natural-language task capture and adaptive replanning; AI proposes and customers decide and act.

## Product promise and non-goals
AI understands, suggests and plans; customers decide and act. No booking, payment, contact, messages (including push, SMS, WhatsApp and email), notifications, professional assignment/management, discounts, pricing changes, membership, or live UC integrations. No autonomous external actions. No fake UC bookings or implied affiliation. No pressure to create work where none is needed.

## P0 user stories and acceptance
| ID | User story | Acceptance |
|---|---|---|
| P01 | I can describe my household naturally or manually | AI previews extracted assets and preferences; unknown fields stay unknown; edit/approve before saving; skip AI and enter manually |
| P02 | I can see and change my home profile | Add/edit/remove rooms/assets and log past maintenance; IDs remain stable; manual deletion confirms and handles references |
| P03 | I can generate a useful 90-day plan | AI uses current profile, existing tasks, history and preferences; produces zero to eight grounded suggestions, not generic tasks for nonexistent assets; dates optional and tentative |
| P04 | I can understand why each suggestion exists | Each card shows a short rationale, known context, assumptions and whether a date is a personal scheduling suggestion rather than a technical deadline |
| P05 | I can decide what to keep | Accept, edit or dismiss proposals individually; deciding on one suggestion does not unnecessarily invalidate unrelated suggestions in the same proposal; remaining actions are revalidated and safely rebased to the new revision; genuinely stale or conflicting proposals remain blocked; no mutation before approval; accepted tasks persist on reload; duplicate actions never execute; dismissals suppress repeats unless relevant context changes or user explicitly asks |
| P06 | I can capture an everyday need | Natural-language text becomes a task proposal or clarification question, e.g. guests coming next weekend; never silently schedules |
| P07 | I can manage accepted tasks | Add manually, edit, mark complete, defer or delete; status and completion dates are correct; completed work does not imply a UC booking |
| P08 | I can adapt my schedule | Explicit Replan produces before/after diffs for pending tasks; preserve completed tasks, manual locked dates and edits; apply only approved valid changes |
| P09 | I can recover from errors | Loading, empty, invalid output, provider failure, missing config, offline and quota states; restored proposals are revalidated against current household state and stale ones cannot be approved; manual CRUD stays usable; retry is explicit; no data loss |
| P10 | I can use this privately | Explain local storage, loss/reset and Google's free-tier data use before live submission. Screen input and saved context before sending. Never transmit PII, confidential information or private research responses. Offer local manual entry and a synthetic sample. |

### Required customer messages and acceptance checks

- **Before live submission:** “Your saved plan stays in this browser. When you request live AI, relevant details go to Google Gemini. Google may use inputs and responses to improve its products, including human review. Use fictional household details only. Do not enter personal or confidential information.” Block unsafe submissions locally and recheck server-side. Use synthetic data exclusively in testing and evaluation.
- **Free limit reached:** “We've reached the free AI usage limit. Your saved plan is still available. You can continue planning manually or try again later.” Preserve drafts and accepted data. Offer manual actions, no upgrade prompt or automatic retry. Distinguish quota or configuration failure from a valid empty plan.
- **Release gate:** Verify ₹0 setup and fail-closed quota behaviour. If eligible live testing is unavailable, mark it pending; fixture results cannot replace live verification.

P1 only after P01–P10 pass: calendar, enhanced history views, progress summaries, detailed analytics, export and optional research-only intent feedback. Basic history and reset remain P0. No reminders, notifications or booking CTA.

## Screens and flow
- `/`: welcome, mode badge, privacy disclosure, “Describe my home”, “Explore sample home”.
- `/onboarding`: free text with examples, optional manual form, AI review cards, confirm profile.
- `/home`: next relevant tasks, a “Generate my plan”/“Replan” CTA, proposed vs accepted tasks, capture bar, no-needs empty state.
- `/plan`: list and optional calendar tabs; upcoming, unscheduled, deferred, completed; task detail drawer, manual add and proposal review.
- `/my-home`: assets, rooms, preferences, manual history, settings, local export/reset; mode visible everywhere AI appears.
Mobile navigation: Home / Plan / My Home. Desktop: sidebar with same information architecture. No chatbot-only experience. Use a crisp white background, light-gray surfaces, near-black text, a vibrant purple primary accent and sparing green status accents; clean cards, accessible contrast, no official branding claims. Label AI suggestions as suggestions, distinguish drafts from accepted tasks.

## Example evaluation journey (synthetic)
User: “I live in a 2BHK with one AC and a water purifier. I have guests next Sunday and only have time on weekends. I got the AC serviced last month; I don't remember the purifier service date.”
AI extracts profile, asks for missing purifier model/date if needed, proposes guest-related cleaning only if relevant and a tentative weekend plan, treats recent AC maintenance as context (does not invent a repeat due date), suggests checking purifier history rather than declaring it overdue. Customer edits/accepts tasks. User later says “I'm travelling this weekend”; AI returns a proposed schedule diff, preserving completed tasks and locked dates. Customer accepts a suitable change. All accepted state persists on reload. If there are no relevant tasks, AI says so.

## Measurement plan (proposed, not measured)
Prototype local leading indicators: onboarding completion; generation success and latency; suggestion acceptance among suggestions shown; share of users with at least one accepted task; suggestion modification and dismissal rates; task completion and deferral; replan acceptance; a lightweight perceived-planning-effort rating and a research-only "would consider UC" intent prompt shown after task selection. Track locally with event names and opaque IDs only; never store raw prompts, raw AI responses or personal survey data; optional user-controlled export. These are local proxy signals, not measured repeat-booking rates, UC bookings or retention uplift, and must never be presented as such.
Future production: connect actual completed anchor and subsequent booking records with consent; evaluate 90-day repeat booking for eligible cohorts through a controlled experiment. Track unnecessary service pressure, inaccurate suggestions and customer trust as guardrails. No retention uplift claim from this standalone MVP.

## Definition of MVP done
P01–P10 tested; mobile and desktop; fixture demo works without credentials and clearly says demo; live AI successfully handles different novel inputs with valid structured outputs and may correctly return zero suggestions; stale/invalid/restored proposals cannot mutate saved state; secrets never in client; protected live API with shared global quota; production build passes; actual Vercel URL only claimed once deployed and verified by user/agent. A real model call and a successful fixture test are different evidence, and real AI verification is mandatory before evaluator-ready acceptance.
