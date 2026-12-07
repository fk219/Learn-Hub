# LearnHub — case study

**Live:** [learnhub.furqankhan.dev](https://learnhub.furqankhan.dev) · **Admin:** [learnhub-admin.furqankhan.dev](https://learnhub-admin.furqankhan.dev) · **Source:** [github.com/fk219/Learn-Hub](https://github.com/fk219/Learn-Hub) · **CI:** [ci.yml](https://github.com/fk219/Learn-Hub/actions/workflows/ci.yml)

![Architecture](architecture.svg)

| Proof | Where |
|---|---|
| Live learner site | https://learnhub.furqankhan.dev |
| Live admin ledger | https://learnhub-admin.furqankhan.dev |
| Demo admin | `admin@learnhub.example` / `LearnHub123!` |
| Demo learner | `demo@learnhub.example` / `LearnHubDemo123!` |
| Tests | 32 API tests + 1 Playwright learning flow; `cd apps/api && npm test` |
| CI | https://github.com/fk219/Learn-Hub/actions/workflows/ci.yml |

## Problem

Most course sites present a feed. LearnHub needs a route: a course is a sequence of modules and lessons, each lesson names the work it enables, and the learner always sees the next open lesson. A separate admin ledger manages the catalogue and reads real enrollment and order records. The paid path adds Stripe checkout, signed webhooks, refunds, and receipt delivery without duplicating enrollments or receipts.

## Constraints

- Three apps in one monorepo: learner web, admin ledger, and one Express API.
- Learner progress is account-scoped, not browser-scoped.
- Demo enrollment must work without payment.
- Paid checkout must be retry-safe and webhook-safe.
- Receipt delivery must survive a retried webhook and a crashed worker.
- The deployment is one Render API plus two static builds and MongoDB Atlas.

## Architecture

- **Course route:** ordered modules contain lessons with a `kind` (`lesson`, `lab`, `critique`, `project`), a duration, and an objective. The next open lesson is derived from the learner's completed lesson IDs.
- **Auth:** JWT access tokens; a learner token is rejected by admin routes.
- **Checkout:** Stripe Checkout for one or more published courses, with a buyer-scoped idempotency key.
- **Webhook:** the raw body is verified against `stripe-signature`; each event id is claimed in `WebhookEvent` before fulfilment.
- **Fulfilment:** mark the order paid, upsert one enrollment per course, and enqueue one receipt with a dedupe key.
- **Outbox:** a worker claims messages with a Mongo lease, so two API instances cannot send the same receipt; a crashed worker's message is retried after the lease expires.
- **Refunds:** call Stripe with an idempotency key, revoke access unless another paid order still covers the course, and queue one buyer notice.
- **Admin ledger:** real course, learner, enrollment, order, and paid-order counts from the API.

## Failure handling

1. **Double checkout:** the buyer-scoped idempotency key returns the same order and checkout URL.
2. **Replayed webhook:** the event-id ledger acknowledges the duplicate without rerunning fulfilment.
3. **Duplicate receipt:** the outbox dedupe key and lease prevent a second send.
4. **Crashed worker:** the lease expires and another worker retries the message.
5. **Refund with another paid order:** access is revoked only when no other paid order still covers the course.
6. **Delayed payment methods:** the order stays pending until `async_payment_succeeded` or a failure event.

## Tests and evidence

- **32 API tests across 6 suites:** auth, courses, enrollments, payments, admin, health.
- **1 Playwright learning flow:** demo learner enrolls, completes a lesson, and reloads the route.
- `npm test` in `apps/api/`; `npm run build` at the repo root; `npm run lint` in `apps/admin/`.

## Trade-offs

- **Demo enrollment beside paid checkout.** Learners can enter without a card; the paid path is real but optional. This keeps the demo reviewable and the payment code isolated.
- **One API for learner and admin.** Simpler deploys and shared models; the cost is one blast radius.
- **Mongo lease instead of a dedicated queue.** Good enough for the free-tier deployment and demonstrably crash-safe; a high-volume system would use SQS/Redis.
- **Stripe only.** No other gateway, no tax engine, no invoicing.
- **Admin order view is read-only.** Refunds are an explicit admin action; there is no fulfilment workflow beyond access.

## What I would change next

- Add rate limits on auth, checkout, and the general API (added in this pass).
- Add metrics for webhook lag, outbox age, and refund failures.
- Add a content authoring flow for lessons instead of seeded course documents.
- Add a search index for the catalogue.
- Add a load test for concurrent checkout and webhook delivery.

## Review path

Use the [90-second walkthrough](walkthrough.md) and the [security and performance pass](security-performance.md).
