# Meterly architecture

## Demo (this repo)

```mermaid
flowchart LR
  Customer["Customer app<br/>x-api-key header"] --> Gateway["Metered endpoint<br/>POST /v1/echo"]
  Gateway --> Auth["Key auth<br/>SHA-256 hash lookup"]
  Auth --> Rate["Rate limiter<br/>per-key, per-minute"]
  Rate --> Meter["Usage meter<br/>daily aggregates"]
  Meter --> Billing["Billing engine<br/>plan + overage + GST"]
  Billing --> Dashboard["SaaS dashboard<br/>keys · usage · invoice"]
```

- Zero external dependencies: Node.js built-in HTTP server only, so the demo
  runs anywhere with `npm start`.
- API keys are generated with `crypto.randomBytes`, shown once, and stored
  only as SHA-256 hashes. Authentication compares hashes in constant time.
- Usage is kept as daily aggregates plus a short recent-events list.
- The billing engine (`src/billing.js`) is pure and unit-tested: flat plan
  price, overage per started block of 1,000 calls, 18% GST.

## Production version

| Concern | Demo | Production |
| --- | --- | --- |
| Tenants, keys, invoices | In-memory seed | Postgres with row-level tenant isolation |
| Usage events | Daily aggregates | Append-only event log + async rollups, idempotency keys to prevent double-billing |
| Rate limiting | In-memory window | Redis token bucket per key |
| Payments | Invoice estimate only | Razorpay/Stripe subscriptions + webhook reconciliation |
| Failed payments | Not handled | Dunning emails, grace period, key suspension |
| Observability | Recent-events list | Structured logs, metrics, alerts on ingestion lag |

## Key design decisions

1. **Hash keys, never store them.** A leaked database must not leak live keys.
2. **Meter at the gateway.** Billing data comes from authenticated traffic,
   never from numbers the customer reports.
3. **Overage instead of hard cutoff.** Customers keep working past quota and
   pay for the extra usage; rate limits still protect the platform.
4. **Pure billing function.** Pricing rules are isolated and testable without
   a server or database.
