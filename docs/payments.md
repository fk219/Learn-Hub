# Checkout, webhooks, and the receipt outbox

The learner app keeps a direct preview enrollment for visitors, and a real checkout
page for paid courses. The payment path is a real implementation of the part that is
usually wrong in a course marketplace: a Stripe session, a signed webhook, an
event-id ledger, one enrollment per course, a receipt that survives a failed email
provider, and a refund that revokes access.

## Order states

```
checkout ──> pending ── webhook paid ──> paid ── admin refund ──> refunded
                │
                └── session expired / async payment failed ──> failed
```

`Order` stores the Stripe session id, the payment-intent id used for refunds, the
checkout URL, the buyer, the purchased courses with their price snapshot, the amount
and currency, `paidAt`, and `refundedAt`.

## Creating a checkout

`POST /api/payments/checkout` accepts:

```json
{
  "courseIds": ["..."],
  "idempotencyKey": "a-client-generated-key"
}
```

The route:

1. Rejects unauthenticated requests.
2. Deduplicates course ids and rejects unpublished or missing courses.
3. Rejects a basket with mixed currencies, because one Stripe session has one
   currency.
4. If `idempotencyKey` is present and an order already exists for this buyer and
   key, returns the stored `checkoutUrl` with `idempotentReplay: true`.
5. Creates the Stripe session with success and cancel URLs built from `WEB_APP_URL`.
6. Inserts the order with a unique partial index on `(userId, idempotencyKey)`.
   If the insert loses a race, the route returns the winning order's URL.

Limits:

- The Stripe session is created before the order insert. A crash between the two
  leaves an orphaned Stripe session with no local order. Stripe expires sessions
  on its side, and the client can start a new checkout.
- `checkoutUrl` is stored because a replay cannot recreate the same Stripe URL.

## Webhooks

`POST /api/webhooks/stripe` is mounted before `express.json()` and reads the raw
body. In normal mode:

1. `stripe-signature` is required.
2. `STRIPE_WEBHOOK_SECRET` is required.
3. `stripe.webhooks.constructEvent` verifies the HMAC over the exact raw bytes.
4. A bad or missing signature returns 400; it is not retried as a server error.

Events handled:

| Event | Effect |
|---|---|
| `checkout.session.completed` with `payment_status` not `unpaid` | Mark paid and fulfil |
| `checkout.session.completed` with `payment_status: "unpaid"` | Reply `{ pending: true }`; wait for settlement |
| `checkout.session.async_payment_succeeded` | Mark paid and fulfil |
| `checkout.session.async_payment_failed` | Mark a pending order failed |
| `checkout.session.expired` | Mark a pending order failed |

In `STRIPE_MOCK=1` mode the raw body is parsed as JSON and no signature is checked.
That mode exists for the demo and tests; it is not a production configuration.

### Event ledger

Every event with an `id` is claimed in `WebhookEvent` before fulfilment. A duplicate
delivery returns `{ received: true, duplicate: true }` and does not rerun the body.
A processing row older than 60 seconds can be reclaimed, so a crash mid-fulfilment is
repaired by Stripe's retry instead of being stuck forever. A failed handler writes
`status: failed` and returns 500, which tells Stripe to retry. Events without an id
still run, but cannot be deduplicated by the ledger.

## Fulfilment

`handleCheckoutCompleted(session)` is safe to run more than once:

1. Find the order by `stripeCheckoutSessionId`. If it does not exist, return
   `{ handled: false }` and leave the event alone.
2. If the order is not paid, run a conditional update from any non-paid status to
   `paid`, set `paidAt`, and return the new document.
3. For every purchased course, upsert an enrollment with
   `{ userId, courseId }`. The unique index is the real guard; a duplicate-key error
   is ignored, any other error is rethrown.
4. Enqueue one `order.receipt` message with `dedupeKey: receipt:<orderId>`, using an
   upsert so repeated deliveries do not create a second message.

The fulfilment body runs even when the order was already paid. That is deliberate:
if a previous delivery crashed after the status write but before the enrollments or
receipt, the next delivery repairs the missing work.

## Outbox

`Outbox` stores `type`, `dedupeKey`, `payload`, `status`, `attempts`, `lastError`,
`nextAttemptAt`, `lockedAt`, `lockedBy`, and `sentAt`. The unique `dedupeKey` makes
enqueueing idempotent.

`dispatchOutbox()` claims one due message at a time with a conditional
`findOneAndUpdate`: it must be `pending`, due, and either unlocked or leased by a
worker whose 60-second lock has expired. That makes concurrent API instances safe:
each message is sent by one worker, and a crashed worker's message is retried after
the lease expires. On success the message becomes `sent`; on failure `attempts`
increments and the message gets an exponential backoff (30 seconds, 1 minute, 2
minutes, 4 minutes, then 8 minutes, capped at 15 minutes). After five failed attempts
it moves to `failed`.

Delivery is at-least-once, not exactly-once: a crash between the provider accepting
an email and the `sent` write can send the same receipt twice. The dedupe key
prevents duplicate queue rows, not duplicate provider calls.

The default demo transport writes to stdout. With `EMAIL_TRANSPORT=resend` and
`RESEND_API_KEY`, receipts and refund notices are sent through Resend from
`no-reply@furqankhan.dev`. The admin API exposes `GET /api/admin/outbox` with the
latest 200 messages and the pending count. The worker starts with the API on a
15-second interval and calls `unref()` so tests and short-lived scripts can exit.

## Refunds

`POST /api/admin/orders/:id/refund` is admin-only:

1. A paid order is refunded through Stripe with
   `idempotencyKey: refund:<orderId>`. `STRIPE_MOCK=1` skips the Stripe call.
2. The order moves from `paid` to `refunded` with a conditional update; a second
   request returns the same order with `idempotentReplay: true`.
3. For each course in the order, the enrollment is revoked unless another paid order
   for the same learner still covers that course.
4. One `order.refunded` message is queued with `dedupeKey: refund:<orderId>`.

A real-mode refund requires the order to have a Stripe payment-intent id, which is
recorded from `checkout.session.completed`. An order paid before that field existed,
or a manually inserted paid order, returns 409 rather than pretending to refund it.

## Indexes

| Collection | Index | Why |
|---|---|---|
| `orders` | unique `stripeCheckoutSessionId` | One local order per Stripe session. |
| `orders` | unique partial `(userId, idempotencyKey)` | Double-submit and replay safety. |
| `orders` | `(userId, createdAt)` | Learner order history. |
| `orders` | `(status, createdAt)` | Admin paid-order and revenue queries. |
| `enrollments` | unique `(userId, courseId)` | One enrollment per learner per course. |
| `outbox` | unique `dedupeKey` | One receipt and one refund notice per order. |
| `outbox` | `(status, nextAttemptAt)` | Due-message scan for the worker. |
| `webhook_events` | unique `(provider, eventId)` | One row per delivered Stripe event. |

## What the tests prove

`apps/api/tests/payments.test.js` covers:

- Checkout requires auth and returns a pending order with a URL.
- The same idempotency key returns one order and the same URL.
- Mixed currencies are rejected.
- A correct Stripe signature is accepted; a forged one returns 400.
- Repeated fulfilment leaves one enrollment and one receipt.
- A duplicate event id is ignored by the ledger on the second delivery.
- An `unpaid` completed session stays pending.
- Expired sessions mark the order failed.
- The outbox retries after a transport failure and sends on the next attempt.
- A live lease blocks a second worker; an expired lease is reclaimed.
- An admin refund revokes access, queues one notice, and is idempotent.
- A second paid order for the same course keeps access after one refund.
- A pending order cannot be refunded, and a learner cannot call the admin route.

`apps/web/e2e/learning.spec.js` covers the learner flow: demo sign-in, course
enrollment, lesson completion, reload, and the persisted route position. A second
flow buys a paid course through the mock checkout, settles the event, and confirms
the course appears in My learning.

## Honest limits

- **The checkout page is a demo.** With `STRIPE_MOCK=1` the browser lands on
  `/mock-checkout/:sessionId`, which posts a mock event. Real mode redirects to
  Stripe's hosted page; no card data touches this app.
- **Email is opt-in.** The default outbox transport logs. Set
  `EMAIL_TRANSPORT=resend` and `RESEND_API_KEY` to send through Resend. The demo
  can run without an email provider.
- **Delivery is at-least-once.** A crash after the provider accepts an email but
  before the `sent` write can duplicate that email.
- **Refunds are admin-initiated.** There is no `charge.refunded` webhook handler for
  refunds started in the Stripe dashboard; those would need the same fulfilment path.
- **No tax, coupons, invoices, or payment-method management.** The session is a
  single line per course at the seeded price.
