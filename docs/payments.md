# Checkout, webhooks, and the receipt outbox

The learner app enrolls directly, because this portfolio project does not take money
from visitors. The payment path is still a real implementation of the part that is
usually wrong in a course marketplace: a Stripe session, a signed webhook, one
enrollment per course, and a receipt that survives a failed email provider.

## Order states

```
checkout ──> pending ── webhook paid ──> paid
                │
                ├── session expired / async payment failed ──> failed
                └── refund webhook (not implemented) ────────> refunded
```

`Order` stores the Stripe session id, the checkout URL, the buyer, the purchased
courses with their price snapshot, the amount and currency, and `paidAt`.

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
`nextAttemptAt`, and `sentAt`. The unique `dedupeKey` makes enqueueing idempotent.

`dispatchOutbox()` selects pending messages whose `nextAttemptAt` is due, sends each
one, and on failure increments `attempts` and schedules an exponential backoff
(30 seconds, 1 minute, 2 minutes, 4 minutes, then 8 minutes, capped at 15 minutes).
After five failed attempts the message moves to `failed`. A successful send marks it
`sent` with `sentAt`.

The default demo transport writes to stdout. With `EMAIL_TRANSPORT=resend` and
`RESEND_API_KEY`, receipts are sent through Resend from `no-reply@furqankhan.dev`.
The admin API exposes `GET /api/admin/outbox`.
with the latest 200 messages and the pending count. The worker starts with the API
on a 15-second interval and calls `unref()` so tests and short-lived scripts can
exit.

## Indexes

| Collection | Index | Why |
|---|---|---|
| `orders` | unique `stripeCheckoutSessionId` | One local order per Stripe session. |
| `orders` | unique partial `(userId, idempotencyKey)` | Double-submit and replay safety. |
| `orders` | `(userId, createdAt)` | Learner order history. |
| `orders` | `(status, createdAt)` | Admin paid-order and revenue queries. |
| `enrollments` | unique `(userId, courseId)` | One enrollment per learner per course. |
| `outbox` | unique `dedupeKey` | One receipt per order. |
| `outbox` | `(status, nextAttemptAt)` | Due-message scan for the worker. |

## What the tests prove

`apps/api/tests/payments.test.js` covers:

- Checkout requires auth and returns a pending order with a URL.
- The same idempotency key returns one order and the same URL.
- Mixed currencies are rejected.
- A correct Stripe signature is accepted; a forged one returns 400.
- Repeated fulfilment leaves one enrollment and one receipt.
- Mock webhook deliveries are safe to repeat.
- An `unpaid` completed session stays pending.
- Expired sessions mark the order failed.
- The outbox retries after a transport failure and sends on the next attempt.

`apps/web/e2e/learning.spec.js` covers the learner flow: demo sign-in, course
enrollment, lesson completion, reload, and the persisted route position.

## Honest limits

- **No live checkout UI.** The learner app enrolls directly; the checkout route is
  exercised by API tests and can be called by a client, but there is no cart page.
- **Email is opt-in.** The default outbox transport logs. Set
  `EMAIL_TRANSPORT=resend` and `RESEND_API_KEY` to send through Resend. The demo
  can run without an email provider.
- **No distributed worker lock.** Two API instances can scan the same due message.
  The dedupe key prevents duplicate records, not duplicate sends. Production needs
  an atomic claim with a lease.
- **No event-id ledger.** Stripe may deliver the same event id; fulfilment is
  idempotent by state rather than by event id.
- **No refunds.** The `refunded` status exists, but there is no refund handler or
  Stripe refund call.
- **No tax, coupons, invoices, or payment-method management.** The session is a
  single line per course at the seeded price.
