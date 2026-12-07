# LearnHub

> A course route that always shows the next piece of work.

[![Live demo](https://img.shields.io/badge/live-learnhub.furqankhan.dev-2ea44f?style=flat-square)](https://learnhub.furqankhan.dev)
[![Portfolio](https://img.shields.io/badge/portfolio-furqankhan.dev-111111?style=flat-square)](https://furqankhan.dev)
[![License](https://img.shields.io/badge/license-MIT-blue?style=flat-square)](LICENSE)

LearnHub is a studio-style learning platform for people who want a sequence rather than an endless content feed. A course is a visible route of modules and lessons, each lesson names the work it should make possible, and progress follows the learner's account. A separate admin ledger manages the catalogue and reads the enrollment record.

The learner landing page is a studio wall: the current route hangs as a taped sheet with pinned desk notes, and the module route draws itself as a line of stops below.

Part of [Furqan Khan's portfolio](https://furqankhan.dev).

## Review this project

- [Case study](docs/case-study.md): the course route, checkout/webhook fulfilment, refunds, and trade-offs.
- [Architecture](docs/architecture.svg): learner/admin apps, API, MongoDB, Stripe, the event ledger, and the leased outbox.
- [90-second walkthrough](docs/walkthrough.md): the exact learner and admin demo path.
- [Security and performance pass](docs/security-performance.md): rate limits, webhook verification, event claims, indexes, and live LCP.
- [CI](https://github.com/fk219/Learn-Hub/actions/workflows/ci.yml): 32 API tests plus the Playwright learning flow.

**Live:** https://learnhub.furqankhan.dev · **Source:** https://github.com/fk219/Learn-Hub · **Case study:** https://furqankhan.dev

## What it is

The repository is a three-app monorepo:

- `apps/web` is the learner app: catalogue, course record, enrollment, lesson progress, and "My learning".
- `apps/admin` is the admin ledger: course management, learners, enrollments, and orders.
- `apps/api` is a single Express API backed by MongoDB.

On first boot the API seeds six courses with 72 lessons, one administrator, and a demo learner with three active enrollments. The learner's progress is stored in MongoDB and is scoped to their account, not to the browser.

## The signature idea

Most course sites present a feed. LearnHub presents a route:

```
module -> lesson -> lab -> critique -> project
```

A course is an ordered set of modules. Each module contains lessons, and every lesson carries a `kind` (`lesson`, `lab`, `critique`, or `project`), an estimated duration, and an objective. The UI reads the route in order, then uses the learner's completed lesson IDs to find the first lesson that is still open. That lesson becomes the "next" action on the course page and on My learning.

Because progress is account-scoped, signing in on another browser restores the same route position. Enrollment is a demo action in the learner flow; no payment is taken.

## What works

### Learner

- Register, sign in, and sign out with JWT authentication.
- Browse the seeded catalogue with search, category, level, and sort controls.
- Open a course to read its outcomes, modules, lesson objectives, and lesson kinds.
- Enroll directly from the course page (demo action, no payment).
- Mark a lesson complete or move it back to open. The API stores the lesson ID and the last selected lesson.
- Continue from the next open lesson, with per-course and overall completion percentages.
- Use responsive layouts and a mobile navigation menu.

### Admin ledger

- Real course, learner, enrollment, order, and paid-order counts from the API.
- Create a course, edit its details, publish or unpublish it, and delete it.
- Live enrollment counts per course, calculated from the enrollment records.
- A learner account list and an order view that explains why the seeded demo has no payment records.
- Seeded administrator access only. A learner token is rejected by the admin routes and by the admin app.

The console does not invent instructors, ratings, learner counts, revenue charts, or testimonials. It reads records that exist in the database.

### Payments and fulfilment (API only)

- Create a Stripe checkout session for one or more published courses; the request accepts a buyer-scoped idempotency key so a double submit returns the same order and URL. Paid courses expose this from the course page; free courses keep direct enrollment.
- Verify the `stripe-signature` header against the raw request body; invalid signatures are rejected with a 400.
- Claim each Stripe event id in `WebhookEvent` before fulfilment, so a redelivered event is acknowledged without rerunning the body.
- Mark an order paid on `checkout.session.completed` or `checkout.session.async_payment_succeeded`, and leave delayed methods pending until they settle.
- Upsert enrollments idempotently, enqueue one receipt in the outbox, and retry delivery with exponential backoff.
- Refund a paid order from the admin ledger: call Stripe with an idempotency key, revoke access unless another paid order still covers the course, and queue one buyer notice.
- Claim outbox messages with a Mongo lease, so concurrent API instances do not send the same message and a crashed worker's message is retried after the lease expires.
- Mark an order failed when a session expires or an asynchronous payment fails.
- Inspect recent outbox messages and the pending count from the admin API.

## Screenshots

| Home | Catalogue |
|---|---|
| ![LearnHub home](docs/screenshots/home.png) | ![LearnHub catalogue](docs/screenshots/courses.png) |

| Course record | The route |
|---|---|
| ![Course record](docs/screenshots/course.png) | ![Course route](docs/screenshots/route.png) |

| My learning | Admin ledger |
|---|---|
| ![My learning](docs/screenshots/my-courses.png) | ![Admin ledger](docs/screenshots/admin-dashboard.png) |

## Tech stack in detail

| Layer | Technology | What it does here |
|---|---|---|
| Learner app | React 18, Vite 4, Tailwind CSS, React Router 6 | Catalogue, course route, auth screens, progress UI |
| Admin app | React 18, Vite 4, Tailwind CSS, React Router 6 | Ledger layout and course, learner, and order views |
| API | Node.js, Express 4 | REST surface under `/api`, CORS, Helmet, central error handling |
| Validation | Zod 4 | Request schemas for auth, admin course writes, enrollment, and progress |
| Auth | `jsonwebtoken`, `bcryptjs` | Bearer access tokens, password hashing, admin role guard |
| Data | MongoDB, Mongoose 8 | `User`, `Course`, `Enrollment`, `Order`, `Outbox`, and `WebhookEvent` models |
| Payments (optional) | Stripe SDK | Signed webhook verification, event-id ledger, checkout sessions, order idempotency, refunds, and a leased receipt outbox |
| Tests | Jest 29, Supertest, `mongodb-memory-server` | 32 API tests against an in-memory database |
| Browser tests | Playwright | Demo learner enrolls, completes a lesson, and reloads the route |
| Deployment | Render Blueprint, MongoDB Atlas | One API web service and two static app builds |

## Architecture

The learner and admin apps are static React builds. Both call the same Express API with a bearer token; the admin app additionally requires the `admin` role. The API owns validation, authentication, enrollment, progress, course writes, and the optional Stripe webhook. MongoDB is the only persistent store.

The payment path sits beside the learner demo. A paid course shows **Buy this course** on the course page, which calls `POST /api/payments/checkout` and redirects to Stripe (or the local mock checkout when `STRIPE_MOCK=1`). A signed `checkout.session.completed` webhook claims the event id, marks the order paid, and upserts one `Enrollment` per course. Receipt delivery is written to an `Outbox` with a unique dedupe key and an atomic Mongo lease, so a repeated webhook cannot enqueue a second receipt and two API instances cannot send the same message. `GET /api/admin/outbox` exposes the queue, and `POST /api/admin/orders/:id/refund` reverses a paid order. See [docs/payments.md](docs/payments.md) for the state machine and tests.

```
Learner app ──┐
              ├── HTTPS + JWT ──> Express API ──> MongoDB
Admin ledger ─┘                       │              ├── users, courses
                                      │              ├── enrollments
                                      └── Stripe      └── orders, outbox
```

Repository layout:

```
apps/
  api/
    src/
      config/       env, database, Stripe
      middleware/   JWT auth, admin guard
      models/       User, Course, Enrollment, Order, Outbox, WebhookEvent
      routes/       auth, courses, me, payments, admin, webhooks
      services/     admin bootstrap, JWT, password, course seed, slug, Stripe webhook, webhook ledger, refunds, outbox
      scripts/      disposable E2E API server
    tests/          6 Jest suites, 32 tests
  web/
    src/
      components/   header, footer, course card, auth frame
      contexts/     auth provider
      lib/          API client, course progress helpers
      pages/        home, catalogue, course, my learning, auth, about, contact
      e2e/          Playwright learner flows
  admin/
    src/
      components/   ledger layout
      lib/          admin API client
      pages/        overview, courses, learners, orders, login
docs/screenshots/
render.yaml
```

## Run it locally

### Prerequisites

- Node.js 22 (the version in `.nvmrc` and the Render builds)
- MongoDB running locally, a MongoDB Atlas URI, or no URI at all for the in-memory development fallback

### Install

```bash
npm install
```

This installs the root workspace tooling and all three workspaces.

### Environment

```bash
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
cp apps/admin/.env.example apps/admin/.env
```

| Name | Required | Purpose |
|---|---|---|
| `MONGODB_URI` | Production; optional in development | MongoDB connection string. If unset in development, the API starts `mongodb-memory-server`. |
| `JWT_SECRET` | Yes | Signs and verifies access tokens. Auth requests fail without it outside tests. |
| `JWT_EXPIRES_IN` | No | Token lifetime. `.env.example` uses `7d`; the code fallback is `15m`. |
| `ADMIN_EMAIL` | Yes | Email for the single seeded administrator. |
| `ADMIN_PASSWORD` | Yes | Password for the seeded administrator. |
| `DEMO_EMAIL` | No | Email for the seeded demo learner. The demo learner is skipped if this or the password is unset. |
| `DEMO_PASSWORD` | No | Password for the seeded demo learner. |
| `CORS_ORIGINS` | No | Comma-separated allowed browser origins. Defaults to the local apps and the production domains. |
| `STRIPE_MOCK` | No | `1` parses webhook events without a Stripe signature. Keep it at `1` for the demo; set it to `0` only with real test keys. |
| `STRIPE_SECRET_KEY` | No | Only needed for a real Stripe checkout session and signature verification. |
| `STRIPE_WEBHOOK_SECRET` | No | Only needed when `STRIPE_MOCK` is not `1`. |
| `WEB_APP_URL` | No | Base URL used in Stripe success/cancel redirects. Defaults to `http://localhost:5173`. |
| `EMAIL_TRANSPORT` | No | `log` keeps the demo local; `resend` sends receipts through Resend. |
| `RESEND_API_KEY` | For email | Resend key that can send from `furqankhan.dev`. |
| `EMAIL_FROM` | No | Sender address for receipts. Defaults to `no-reply@furqankhan.dev`. |
| `EMAIL_REPLY_TO` | No | Reply-to address, normally `furqank219@gmail.com`. |
| `PORT` | No | API port; defaults to `4000`. |
| `VITE_API_URL` | Yes for both frontends | API base URL. Vite bakes it into the build. |
| `VITE_WEB_URL` | Admin app | Learner app URL used by the admin link. |

Set `VITE_API_URL=http://localhost:4000` in both frontend env files. Set `VITE_WEB_URL=http://localhost:5173` in the admin env.

### Run

```bash
npm run dev
```

| App | URL |
|---|---|
| Learner web | http://localhost:5173 |
| Admin ledger | http://localhost:3001 |
| API | http://localhost:4000 |

If port 5173 is already in use, Vite chooses another port. Update `VITE_WEB_URL` in the admin env to match.

On first boot the API seeds the catalogue, the administrator, and the demo learner. The seeded learner has three enrollments and four completed lessons.

### Demo access

| Role | Email | Password |
|---|---|---|
| Administrator | `admin@learnhub.example` | `LearnHub123!` |
| Learner | `demo@learnhub.example` | `LearnHubDemo123!` |

All courses, lesson copy, and accounts are seeded demo data. Do not enter personal information.

## API

All routes are prefixed with `/api`. Admin routes require a bearer token for a user with the `admin` role.

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/health` | Liveness check. Returns `{ ok: true }` when the process is up. |
| `GET` | `/api/ready` | Readiness check. Returns 200 only when MongoDB is connected. |
| `POST` | `/api/auth/register` | Create a learner account and return an access token. |
| `POST` | `/api/auth/login` | Sign in and return an access token. |
| `GET` | `/api/auth/me` | Return the current user from the bearer token. |
| `GET` | `/api/courses` | List published courses. |
| `GET` | `/api/courses/:id` | Return one published course with its modules and lessons. |
| `GET` | `/api/me/enrollments` | List the current learner's active enrollments with course data. |
| `POST` | `/api/me/enrollments` | Enroll the current learner in a published course. |
| `PUT` | `/api/me/enrollments/:courseId/progress` | Mark a lesson complete or open, and save the last lesson. |
| `POST` | `/api/payments/checkout` | Create a Stripe checkout session and a pending order. Optional `idempotencyKey`; replays return the stored URL. |
| `POST` | `/api/webhooks/stripe` | Fulfil a completed checkout event, defer delayed payments, and fail expired sessions. Signature is checked unless `STRIPE_MOCK=1`. |
| `GET` | `/api/admin/stats` | Course, learner, enrollment, order, and paid-order totals. |
| `GET` | `/api/admin/courses` | List every course, including drafts. |
| `POST` | `/api/admin/courses` | Create a course and derive its slug. |
| `PATCH` | `/api/admin/courses/:id` | Update a course, including publish state. |
| `DELETE` | `/api/admin/courses/:id` | Delete a course and its enrollments. |
| `GET` | `/api/admin/users` | List up to 500 learner and admin accounts without password hashes. |
| `GET` | `/api/admin/enrollments` | List up to 500 active enrollments with learner and course references. |
| `GET` | `/api/admin/orders` | List up to 500 orders with learner and course references. |
| `POST` | `/api/admin/orders/:id/refund` | Refund a paid order, revoke access where it is no longer covered, and queue a buyer notice. |
| `GET` | `/api/admin/outbox` | List up to 200 outbox messages and the pending count. |

## Tests

```bash
npm test                              # 32 API tests
npm run test:e2e --workspace apps/web # 3 Playwright flows
```

The API suite runs 32 Jest tests in six suites with Supertest and `mongodb-memory-server`. It covers health and readiness, auth, published-course reads, admin course creation and access control, direct enrollment, lesson progress, checkout idempotency, mixed-currency rejection, signed and invalid Stripe webhooks, duplicate event ids, delayed payments, expired sessions, repeated fulfilment, outbox retry/backoff, outbox lease recovery, and admin refunds with access revocation.

The Playwright suite starts a disposable API and database, signs in as the demo learner, enrolls in a course, marks a lesson complete, reloads the course, and confirms the route position survived. A second flow signs in with the form and checks the seeded progress. A third flow buys a paid course through the mock checkout, settles the event, and finds the course in My learning.

## Evidence

| Claim | Where it is proven |
|---|---|
| A signed Stripe webhook is accepted and a forged one is rejected | `payments.test.js`, using Stripe's own `generateTestHeaderString` |
| Repeated webhook deliveries do not duplicate enrollments or receipts | Event-id ledger test plus unique `(provider, eventId)`, `(userId, courseId)`, and outbox dedupe indexes |
| A double checkout submit returns one order and one URL | Checkout idempotency test |
| Receipt delivery retries with backoff | Outbox test with a failing transport, then a successful one |
| Two workers cannot send the same outbox message | Lease test: a live lock blocks the claim, a stale lock is reclaimed |
| A refund revokes access and is idempotent | Admin refund test, including the second-paid-order case |
| Learner progress survives a reload | `apps/web/e2e/learning.spec.js` |

## Deployment

`render.yaml` defines three Render resources:

- `learnhub-api` is the Express service. Its health check is `/api/health`; `/api/ready` checks MongoDB.
- `learnhub-web` is a static site built from `apps/web`.
- `learnhub-admin` is a static site built from `apps/admin`.

Both static sites use a rewrite to `index.html` for client-side routes. `VITE_API_URL` is set at build time, and the admin build also receives `VITE_WEB_URL`. The blueprint generates `JWT_SECRET` and expects `MONGODB_URI`, `ADMIN_PASSWORD`, and `DEMO_PASSWORD` to be supplied in Render. If you use different Render service names or custom domains, update those URLs and set `CORS_ORIGINS` to match.

Create a MongoDB Atlas database, allow the Render service to connect, and start the API once so the catalogue and demo accounts are seeded. No Stripe keys are needed while `STRIPE_MOCK=1`.

## Limits and notes

- Paid courses show a checkout button. The demo runs with `STRIPE_MOCK=1`, which routes to `/mock-checkout/:sessionId` and skips signature verification. Set `STRIPE_MOCK=0` and supply real keys before claiming signed webhooks in production. The preview-enrollment link remains for visitors who do not want to go through checkout.
- The outbox transport logs to stdout in the demo and sends through Resend when `EMAIL_TRANSPORT=resend` and `RESEND_API_KEY` are configured. The admin API exposes the queue.
- The outbox uses an atomic Mongo lease (`lockedAt`/`lockedBy`, 60-second expiry), so concurrent API instances do not send the same message. Delivery is at-least-once: a crash after the provider accepts an email can duplicate that email.
- Webhook event ids are stored in `WebhookEvent`. A duplicate event is acknowledged without rerunning fulfilment; a stale processing row is reclaimed after 60 seconds.
- Refunds are admin-initiated and call Stripe with an idempotency key in real mode. A `charge.refunded` webhook started from the Stripe dashboard is not handled.
- All course copy and demo accounts are seeded. The catalogue is not a live school.
- The admin console reads real records from MongoDB. It does not generate synthetic analytics.
- With no `MONGODB_URI` in development, the API uses an in-memory MongoDB instance. Data disappears when that process stops.
- Course cover images are bundled SVG assets in each app's `public/courses` directory.

## License

MIT. See [LICENSE](LICENSE).
