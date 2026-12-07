# LearnHub — security and performance pass

Scope: learner auth, enrollment/progress, admin access, Stripe checkout, webhook fulfilment, refunds, and receipt delivery.

## Authentication and authorization

- JWT access tokens; passwords are hashed with bcryptjs.
- Admin routes require the `admin` role; a learner token is rejected by the admin API and the admin app.
- The admin bootstrap creates exactly one administrator from environment credentials.
- Learner progress and enrollment reads are scoped to the authenticated user.

## Rate limits and input validation

- General API: 300 requests / 15 minutes per IP.
- Auth: 20 requests / 15 minutes per IP.
- Checkout: 20 requests / 10 minutes per IP.
- Live check: `POST /api/auth/login` returns `ratelimit-limit: 20`.
- Limits are skipped in tests and use `trust proxy` so the client IP is correct behind Render/Vercel.
- Zod validates auth, admin course writes, enrollment, progress, and payment requests.
- Stripe webhooks are mounted before `express.json()` so the signature is verified over the raw body; invalid signatures return 400.
- Helmet and a configured CORS origin list are in place.

**Caveat:** the limiter store is process memory. The demo runs one API instance; horizontal scaling should move the store to Redis or MongoDB.

## Payment and data integrity

- A buyer-scoped idempotency key makes a repeated checkout return the same order and URL.
- Each Stripe event id is claimed in `WebhookEvent` before fulfilment; a redelivered event is acknowledged without rerunning the body.
- Enrollments are upserted with a unique `(userId, courseId)` index.
- Receipts use an outbox with a unique dedupe key and a Mongo lease; a crashed worker's message is retried after the lease expires.
- A refund calls Stripe with an idempotency key, revokes access only when no other paid order covers the course, and queues one notice.
- Orders are indexed by user/date and status/date; outbox by status/next attempt; webhook events by provider/event id.
- `/api/health` and `/api/ready` are present; readiness checks the MongoDB connection.

## Performance

Measured on the live learner home at 1440×900, warm API:

| Metric | Result |
|---|---|
| LCP | 0.62 s |
| DOMContentLoaded | 1.41 s |
| Load | 1.41 s |

Build output:

| Bundle | Size | Gzip |
|---|---|---|
| Learner web | 248.90 kB | 74.42 kB |
| Admin ledger | 212.69 kB | 65.30 kB |

The two frontends are separate builds; the admin ledger does not ship in the learner bundle.

## Cold start

The free-tier API can take up to a minute to wake; the first demo login after idle may sit on “Signing in” until it responds. Sign in once after the wake. If the ledger renders zeros from a stale session, sign out and sign in again.

## Findings

- **Fixed in this pass:** the API had no rate limiting. Auth, checkout, and the general API now have separate windows.
- **No authorization gap found** on the reviewed admin and learner routes.
- Webhook verification happens before JSON parsing, which is the correct order for Stripe signatures.
- The outbox lease is crash-safe for the single-instance demo; a high-volume deployment should move to a dedicated queue.
- Next performance step: add a catalogue search index and measure webhook-to-enrollment latency.

## Verification commands

```bash
cd apps/api && npm test
cd ../.. && npm run build
cd apps/admin && npm run lint
```
