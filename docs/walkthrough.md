# LearnHub — 90-second walkthrough

**Demo admin:** `admin@learnhub.example` / `LearnHub123!`  
**Demo learner:** `demo@learnhub.example` / `LearnHubDemo123!`

Open the [learner site](https://learnhub.furqankhan.dev) and the [admin ledger](https://learnhub-admin.furqankhan.dev) beforehand so the free-tier API is awake. If the ledger shows zero records after a long idle, sign out and sign in once.

| Time | What to show | What to say |
|---|---|---|
| 0:00–0:10 | Learner home | “This is a route, not a feed. A course is an ordered set of modules and lessons, and every lesson names the work it enables.” |
| 0:10–0:25 | Catalogue → course | “The course page reads the route in order, then uses the learner's completed lesson IDs to find the next open lesson.” |
| 0:25–0:40 | Enroll → complete a lesson → reload | “Progress is stored against the account, so it survives a reload and another browser. The next action moves forward without the learner hunting for it.” |
| 0:40–0:55 | My learning | “This is the same progress rendered as a personal route, with per-course and overall completion.” |
| 0:55–1:10 | Admin dashboard | “The ledger reads real counts from the same API: courses, learners, enrollments, revenue, and the recent records. No invented charts.” |
| 1:10–1:23 | Admin courses / learners / orders | “The admin can publish or retire a course and read the enrollment record. The learner token is rejected by every admin route.” |
| 1:23–1:30 | Close | “On the paid path, Stripe events are claimed before fulfilment and receipts go through a leased outbox, so a retry does not duplicate access or email.” |

## If asked for the hardest part

The payment path. A Stripe webhook can arrive twice, after a restart, or while another instance is handling the same event. The implementation claims the event id before doing any work, upserts enrollments idempotently, and sends the receipt through an outbox with a unique dedupe key and a Mongo lease. A refund then has to decide whether another paid order still covers the course before revoking access.
