# Meterly — presentation notes

## 30-second pitch

> Companies that sell an API have to build the same boring layer every time:
> API keys, usage tracking, rate limits, quotas and monthly invoices.
> Meterly is that layer as a SaaS. A company creates a key for its customer,
> every API request is metered automatically, and at the end of the month
> Meterly turns that usage into a bill. Think “Stripe, but for API usage.”

## 60-second demo flow

1. **Dashboard** — “This is Finlytics, a company selling an API. They have used
   about 68,000 of their 100,000 included calls this period.”
2. **Create API key** — “They issue a key to a customer. It is shown once;
   we store only its hash, so even a database leak does not expose live keys.”
3. **Send 1 real API call** — “This request goes through the metered endpoint.
   Usage, remaining quota and the invoice all update.”
4. **Simulate 5,000 calls** — “Traffic grows, the chart and invoice move with it.
   Cross the included quota and overage is billed per 1,000 calls.”
5. **Revoke a key** — “If a key leaks, one click blocks it instantly.”

## Who pays, and why

- API-first startups and SaaS companies that charge per request, per record,
  or per AI token.
- They pay because building metering + billing correctly (no double-billing,
  no lost events, GST invoices, failed-payment retries) takes months and is
  not their core product.

## Pricing in the demo

| Plan | Price | Included calls | Overage |
| --- | ---: | ---: | ---: |
| Starter | ₹499/mo | 10,000 | ₹60 / 1,000 |
| Growth | ₹1,999/mo | 100,000 | ₹40 / 1,000 |
| Scale | ₹7,999/mo | 1,000,000 | ₹25 / 1,000 |

## Honest scope

This is a working demo, not a deployed billing product. Data is seeded in
memory. The production version needs Postgres, Redis-backed rate limiting,
idempotent usage ingestion, payment webhooks (Razorpay/Stripe), GST invoice
generation, and dunning for failed payments. See `ARCHITECTURE.md`.
