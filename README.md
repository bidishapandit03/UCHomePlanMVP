# UC HomePlan

**Independent student prototype — not an official Urban Company service.**

AI proposes; customers decide and act. No booking, messaging, notifications, payments, or autonomous external actions.

## Quick start

```bash
# 1. Install
nvm use 24               # Node 24 (engines.node: "24.x")
npm ci                   # install deps from package-lock.json

# 2. Run in demo mode (no credentials required)
AI_MODE=demo npm run dev # starts Next.js dev server at http://localhost:3000

# 3. Run tests
npm test                 # 89 unit tests across 10 files
npm run test:e2e         # 42 desktop + mobile Chromium e2e tests

# 4. Build for production
npm run build            # static pages + server components

# 5. Lint + typecheck
npm run lint             # pass (exit 0)
npm run typecheck        # pass (exit 0)
```

## Live AI configuration (optional, ₹0 constraint)

Live mode requires manual setup — do not configure unless explicitly authorised.

1. **Google AI Studio key** — create a Free project at <https://aistudio.google.com/apikey>
   - Set `GOOGLE_GENERATIVE_AI_API_KEY` in `.env.local` (gitignored)
   - Set `AI_MODEL=gemini-3.1-flash-lite`
   - Set `AI_FREE_TIER_VERIFIED=true` only after verifying unbilled project, no billing account linked, and active allowances

2. **Upstash Redis Free** — create instance at <https://upstash.com>
   - Set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` in `.env.local`

3. **Rate limiting salt** — generate at least 16 random characters
   - Set `RATE_LIMIT_SALT` in `.env.local`

4. **Reconfigure limits** — fill `.env.example` blanks in your private copy with project‑specific RPM, input TPM and RPD allowances (Google Free quotas vary by project). Keep headroom below project limits.

5. **Set `AI_MODE=live`** only for authorised testing. The server assigns `mode`; client badges match.

> **Never** commit credentials. `.env`, `.env.local`, and `.env.*.local` are gitignored. The only public file is `.env.example` with blanks — never fill these in a shared repo.

## Directory structure

```
app/              # Next.js app router pages and API routes
components/       # UI components (shadcn, radix, lucide)
docs/             # PRD, architecture, prompts, implementation plan, build log, QA report
lib/              # Core logic: AI, domain, store, plan formatting, analytics
lib/site.ts       # Central config: site name, disclaimer, mode constants
plays/            # Playwright e2e tests
tests/            # Vitest unit tests
```

## Development workflow

```bash
# Start dev server with demo fixtures (no credentials)
AI_MODE=demo npm run dev

# Run unit tests
npm test                # vitest — 89 tests across 10 files

# Run e2e tests
npm run test:e2e        # playwright — 42 desktop + mobile tests

# Build production
npm run build           # next.build — prerendered + dynamic routes

# Lint + typecheck
npm run lint            # esint . — exit 0
npm run typecheck       # tsc --noEmit — exit 0
```

## Live AI deployment checklist (only if explicitly authorised)

- [ ] Google AI Studio key in `.env.local` (`GOOGLE_GENERATIVE_AI_API_KEY`)
- [ ] `AI_MODEL=gemini-3.1-flash-lite`
- [ ] `AI_FREE_TIER_VERIFIED=true` (operator attestation, not a billing lookup)
- [ ] `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` (Upstash Free instance)
- [ ] `RATE_LIMIT_SALT` (≥16 random chars, server‑only, never NEXT_PUBLIC_)
- [ ] Verify Google Free quotas (RPM/TPM/RPD) and set blanks in `.env.example` privately
- [ ] Set `AI_MODE=live` only for authorised testing
- [ ] Rebuild: `npm run build` (prerendered labels must match server mode)
- [ ] disclose: "Live AI requests send relevant details to Google Gemini. Google may use inputs and responses to improve its products, including through human review."

## Deployment (Vercel Hobby, non‑commercial)

- Default `.vercel.app` URL — no custom domains, no billing
- `vercel` CLI optional; `vercel build` uses the same `next.config.ts`
- Ensure `AI_MODE=demo` is the default; live requires explicit opt‑in
- No `NEXT_PUBLIC_*` variables — all secrets server‑only
- `vercel.json` not required; `next.config.ts` handles runtime and origin checks

## Repository security

- `.env`, `.env.local`, `.env.*.local` — gitignored, never commit
- No ` NEXT_PUBLIC_*` variables anywhere
- API keys and salts only in `.env.local` (developer's private copy)
- `vercel/` directory gitignored; Vercel settings managed via dashboard
- Dependencies pinned via `package-lock.json`; `engines.node: "24.x"`
- No original research files, personal survey responses, or PII in the repo

## Free‑tier limits reminder (Google + Upstash)

| Limit | Source | Notes |
|-------|--------|-------|
| RPM | Google AI Studio rate limit | Project‑specific; set blank in `.env.example` to disable enforcement |
| TPM | Google AI Studio rate limit | Same as above |
| RPD | Google AI Studio rate limit | Same as above |
| Output tokens | Google AI Studio rate limit | Default cap 2 500; override via `AI_MAX_OUTPUT_TOKENS` if needed |
| Commands | Upstash Free | Expiring quota counters only; stay within included commands/storage/bandwidth |
| Vercel | Hobby plan | No billing, no custom domain, default `.vercel.app` URL |
| GitHub | Free | Included with the repo |

## Contact & support

- This is an independent student prototype.
- No auth services, no cloud database, no cross‑device sync.
- Approved household data lives in versioned localStorage; pending AI proposals live in per‑tab sessionStorage.
- For questions, see [AGENTS.md](AGENTS.md), [PRD.md](PRD.md), [ARCHITECTURE.md](ARCHITECTURE.md), and [OPENCODE_PROMPTS.md](OPENCODE_PROMPTS.md).

---

*UC HomePlan is an independent student prototype for AI‑assisted household maintenance planning. It is not an official Urban Company service. AI proposes; customers decide and act. No autonomous external actions.*

