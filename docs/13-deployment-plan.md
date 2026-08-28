# 13 — Deployment Plan

## Environments

```
Development (local)
    ↓  — feature branches, local Postgres or a free-tier cloud dev DB
Staging/Testing (cloud, mirrors production config)
    ↓  — full E2E suite runs here before any release
Production
```

Every environment uses the same Prisma schema and migration history — no schema drift between
staging and production, ever. Environment differences are config (env vars) only.

## Hosting Recommendations (practical, low-cost first — per the brief's own instruction)

| Component | Recommendation | Why |
|---|---|---|
| App (Next.js, frontend + API routes) | Vercel | Native Next.js support, generous free/hobby tier, zero-config CI/CD from Git, matches the monolith architecture in `04-system-architecture.md` |
| Database (PostgreSQL) | A managed serverless Postgres provider (e.g. Neon or Supabase) | Free/low-cost tier sufficient for a single restaurant's data volume; both offer automated backups and easy connection pooling for a serverless app host |
| File storage (menu item images, receipts) | The hosting provider's blob storage, or a low-cost object store | Avoid storing binary files in Postgres |
| Error monitoring | A free-tier error tracker (e.g. Sentry's free plan) | Needed from day one — silent failures in a live restaurant system are unacceptable |
| Domain + HTTPS | Any registrar + the hosting platform's automatic HTTPS (Vercel/most platforms provision this automatically) | No manual certificate management needed |

**Note:** exact free-tier limits and pricing on any of these change often — confirm current
limits at the time of actual signup rather than trusting a number written in this doc; the
architectural fit (serverless Postgres + Vercel for a Next.js monolith) is the durable part of
this recommendation, not any specific tier's numbers.

## Environment Variables

- `DATABASE_URL` — Postgres connection string (pooled connection string for serverless).
- `AUTH_SECRET` / session signing secret.
- `ZOMATO_PARTNER_API_KEY`, `ZOMATO_WEBHOOK_SECRET` — once partner approval is granted.
- `SWIGGY_PARTNER_API_KEY`, `SWIGGY_WEBHOOK_SECRET` — same.
- `SENTRY_DSN` (or equivalent monitoring key).
- `NEXT_PUBLIC_APP_URL`.

All secrets live in the hosting platform's environment-variable store (never committed to the
repo, never in a `.env` file that gets checked in — `.env.local` stays git-ignored).

## Database Migrations

- `prisma migrate deploy` runs as a required step in the deployment pipeline, before the new app
  version starts serving traffic — never a manual, out-of-band step.
- Every migration is reviewed for backward compatibility with the currently-running app version
  during the brief window of a rolling deploy (e.g. don't drop a column the old version still
  reads from in the same migration that ships the code no longer needing it — split into two
  deploys if needed).

## Backups & Recovery

- **Frequency:** daily automated backups at minimum (most managed Postgres providers include this
  on even their low-cost tiers) — confirm the specific provider's included backup frequency and
  retention window at signup, and increase it if the default retention is short.
- **Recovery strategy:** point-in-time recovery via the managed provider's tooling; a documented
  runbook (who to contact, how to trigger a restore) lives alongside this doc, not only in one
  person's head.
- **If the internet goes down:** this is a cloud-hosted app — no internet means no POS/Kitchen/
  Billing. Given the brief's explicit instruction not to build complex offline architecture
  without justification, the practical mitigation is operational, not technical: a documented
  paper-ticket fallback procedure staff can fall back to for the (hopefully rare and short)
  duration of an outage, with orders re-entered once connectivity returns. Revisit true offline-
  first support only if outages prove frequent enough in practice to justify the complexity.
- **If the server/app goes down:** the hosting platform's own uptime/redundancy handles most of
  this automatically (serverless hosts don't have a single server to go down in the traditional
  sense); monitor via the error-tracking tool and set up an uptime check/alert so staff/owner are
  notified quickly rather than discovering it mid-service.
- **If a payment fails:** the order stays in `PENDING`/`PARTIALLY_PAID` — never silently marked
  `COMPLETED`. Cashier retries the payment or switches method; a failed card/UPI transaction is
  never treated as equivalent to cash-in-hand.

## Offline Resilience — What's In Scope Now vs. Not

- **In scope:** graceful failure — if a request fails, the UI shows a clear retryable error, not
  a stuck spinner or silent data loss; cart state in POS persists in local component state so a
  brief network blip doesn't wipe an in-progress order before it's submitted.
- **Not in scope for MVP:** full offline-first architecture with local persistence and background
  sync. Explicitly deferred per the brief's own guidance not to over-build this without a
  demonstrated need.

## Security Plan

- **Authentication:** hashed passwords (never plaintext, never reversible encryption) via a
  standard algorithm (e.g. bcrypt/argon2); session cookies are HTTP-only, secure, same-site.
- **Authorization:** every API route enforces role checks server-side, per `03-user-roles.md` and
  `10-api-architecture.md` — the frontend hiding a control is UX only, never the boundary.
- **Password handling:** minimum complexity requirement; reset flow uses a short-lived,
  single-use token, never emails/displays the actual password.
- **Session management:** sessions expire after a reasonable inactivity window (shorter for
  shared/POS-terminal devices than for an Owner's personal laptop, if that distinction is
  practical to implement); logout invalidates the session server-side, not just client-side.
- **Input validation:** every write validated server-side (never frontend-only), per
  `10-api-architecture.md`'s conventions.
- **API protection:** rate limiting on auth endpoints specifically (login, password reset) to
  blunt brute-force attempts; the aggregator webhook endpoints validate the platform's signature/
  secret on every request, rejecting anything that doesn't verify.
- **SQL injection prevention:** Prisma's parameterized queries by default — no raw string-
  concatenated SQL anywhere in the codebase.
- **XSS protection:** React's default output escaping; any place rendering user-supplied HTML
  (e.g. a rich-text menu description, if ever added) gets explicit sanitization, not raw
  `dangerouslySetInnerHTML`.
- **CSRF considerations:** same-site cookies plus standard framework protections; state-changing
  requests require the authenticated session, not just a guessable URL.
- **Audit logging:** every sensitive write (price change, void, refund, stock adjustment, role
  change) logs to `AuditLog` with before/after state — this is the accountability mechanism the
  brief calls for, and it's enforced in the service layer so it can't be bypassed by hitting the
  DB directly through some other code path.
- **Secrets management:** all API keys/secrets in the hosting platform's environment-variable
  store; the Zomato/Swiggy partner credentials specifically are high-value secrets (they can
  place/modify orders) and should be scoped to the minimum permission each partner API allows.
