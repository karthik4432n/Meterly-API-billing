# Meterly — API Key & Usage Billing SaaS

> **Stripe, but for API usage.**
> Meterly gives API companies the billing layer they would otherwise spend
> months building: API keys, per-request metering, rate limits, quotas,
> overage pricing and monthly invoices.

![Status](https://img.shields.io/badge/status-working%20demo-blue)
![Node](https://img.shields.io/badge/node-%3E%3D18-green)
![Dependencies](https://img.shields.io/badge/dependencies-zero-brightgreen)
![License](https://img.shields.io/badge/license-MIT-lightgrey)

## The problem

Every company that sells an API rebuilds the same infrastructure:

- Issuing and revoking API keys for customers
- Counting every request, accurately, without double-billing
- Enforcing quotas and rate limits
- Turning usage into a monthly invoice with overage and tax

None of that is their product. Meterly is that layer, as a SaaS.

## What this demo does

- **API key management** — create keys (shown once, stored only as SHA-256
  hashes), list masked keys, revoke instantly
- **Metered gateway endpoint** — `POST /v1/echo` authenticates the
  `x-api-key` header, applies a per-key rate limit, and records one billable
  unit per successful call
- **Usage dashboard** — calls this period, quota progress, 14-day usage chart,
  recent metered events
- **Billing engine** — flat plan price + overage per started block of 1,000
  calls + 18% GST, as a pure, unit-tested function
- **Plan-based quotas** — included calls, overage rate and rate limit come from the tenant's plan (kept in the billing logic, not shown as pricing cards)
- **Live demo controls** — send a real metered call or simulate thousands of
  calls and watch usage and the invoice update

## Quick start

No dependencies to install. Requires Node.js 18+.

```bash
npm start
# Meterly demo running at http://localhost:3000
```

Open the dashboard, then try the metered API directly:

```bash
curl -X POST http://localhost:3000/v1/echo \
  -H "x-api-key: mk_live_demo_7f3a9c2e51b84d06a1f0" \
  -H "Content-Type: application/json" \
  -d '{"message":"Hello"}'
```

```json
{
  "message": "Hello",
  "billedUnits": 1,
  "usedUnits": 67421,
  "remainingIncludedUnits": 32579,
  "plan": "Growth"
}
```

Run the tests:

```bash
npm test
```

## API reference

| Method | Route | Purpose |
| --- | --- | --- |
| `GET` | `/` | SaaS dashboard |
| `GET` | `/health` | Health check |
| `GET` | `/api/dashboard` | Tenant, plan, invoice, usage series, recent events |
| `GET` | `/api/plans` | Pricing plans |
| `GET` | `/api/keys` | List API keys (masked) |
| `POST` | `/api/keys` | Create a key — plain key returned once |
| `DELETE` | `/api/keys/:id` | Revoke a key |
| `GET` | `/api/invoice` | Current-period invoice estimate |
| `POST` | `/api/simulate` | Demo only: simulate `{"units": 5000}` calls |
| `POST` | `/v1/echo` | Metered customer API (`x-api-key` required) |

Error behaviour: invalid or revoked keys return `401`; traffic above the
plan's per-minute rate limit returns `429` with `X-RateLimit-*` headers.

## Architecture

```mermaid
flowchart LR
  Customer["Customer app"] --> Gateway["Metered endpoint"]
  Gateway --> Auth["Key auth<br/>hash lookup"]
  Auth --> Rate["Rate limiter"]
  Rate --> Meter["Usage meter"]
  Meter --> Billing["Billing engine"]
  Billing --> Dashboard["Dashboard + invoice"]
```

Details and the production design (Postgres, Redis, payment webhooks,
idempotent ingestion) are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
A 30-second pitch and 60-second demo script are in
[docs/PITCH.md](docs/PITCH.md).

## Project structure

```text
meterly-api-billing/
├── server.js              # entry point
├── src/
│   ├── app.js             # HTTP routes (dashboard API + metered gateway)
│   ├── store.js           # tenants, hashed keys, usage, rate limiting
│   └── billing.js         # plans + pure invoice calculation
├── public/
│   └── index.html         # SaaS dashboard (no build step)
├── test/
│   └── meterly.test.js    # billing, key lifecycle, metering tests
└── docs/
    ├── ARCHITECTURE.md
    └── PITCH.md
```

## Honest scope

This is a **working demo**, not a deployed billing product. Data is seeded in
memory and resets on restart; there is no payment collection yet. The
production path — Postgres with tenant isolation, Redis rate limiting,
append-only usage events with idempotency keys, Razorpay/Stripe webhooks and
dunning — is documented in the architecture notes.

## Roadmap

- [ ] Postgres persistence with tenant isolation
- [ ] Redis-backed rate limiting
- [ ] Idempotent usage ingestion (no double-billing on retries)
- [ ] Razorpay subscriptions + GST invoice PDFs
- [ ] Usage alerts at 80% / 100% of quota
- [ ] Customer-facing usage portal

## License

MIT
