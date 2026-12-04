import request from 'supertest'
import Stripe from 'stripe'
import { createApp } from '../src/app.js'
import { clearTestDb, connectTestDb, disconnectTestDb } from './helpers/testDb.js'
import { User } from '../src/models/User.js'
import { Course } from '../src/models/Course.js'
import { Order } from '../src/models/Order.js'
import { Outbox } from '../src/models/Outbox.js'
import { Enrollment } from '../src/models/Enrollment.js'
import { hashPassword } from '../src/services/password.js'
import { signAccessToken } from '../src/services/jwt.js'
import {
  handleCheckoutCompleted,
  handleCheckoutFailed,
} from '../src/services/stripeWebhook.js'
import { dispatchOutbox } from '../src/services/outbox.js'

const makeCourse = (overrides = {}) =>
  Course.create({
    title: 'Published',
    slug: `published-${Math.random().toString(36).slice(2)}`,
    description: 'd',
    category: 'technology',
    level: 'beginner',
    priceCents: 1000,
    currency: 'usd',
    imageUrl: 'https://example.com/1.jpg',
    published: true,
    ...overrides,
  })

const makeUser = async (overrides = {}) =>
  User.create({
    email: `u-${Math.random().toString(36).slice(2)}@example.com`,
    passwordHash: await hashPassword('ChangeMe123!'),
    name: 'U',
    role: 'user',
    ...overrides,
  })

const makeOrder = (user, course, overrides = {}) =>
  Order.create({
    userId: user._id,
    stripeCheckoutSessionId: `cs_test_${Math.random().toString(36).slice(2)}`,
    amountTotalCents: 1000,
    currency: 'usd',
    status: 'pending',
    items: [{ courseId: course._id, priceCents: 1000 }],
    ...overrides,
  })

describe('payments', () => {
  const originalEnv = { ...process.env }

  beforeAll(async () => {
    await connectTestDb()
  })

  beforeEach(async () => {
    process.env.STRIPE_MOCK = '1'
    await clearTestDb()
  })

  afterAll(async () => {
    process.env = originalEnv
    await disconnectTestDb()
  })

  test('POST /api/payments/checkout requires auth', async () => {
    const app = createApp()
    const res = await request(app).post('/api/payments/checkout').send({ courseIds: [] })
    expect(res.status).toBe(401)
  })

  test('creates a pending order and returns a checkout URL', async () => {
    const app = createApp()
    const reg = await request(app).post('/api/auth/register').send({
      name: 'Alice',
      email: 'alice@example.com',
      password: 'ChangeMe123!',
    })

    const course = await makeCourse()

    const res = await request(app)
      .post('/api/payments/checkout')
      .set('Authorization', `Bearer ${reg.body.accessToken}`)
      .send({ courseIds: [String(course._id)] })

    expect(res.status).toBe(201)
    expect(typeof res.body.checkoutUrl).toBe('string')
    expect(res.body.idempotentReplay).toBe(false)

    const orders = await Order.find({})
    expect(orders).toHaveLength(1)
    expect(orders[0].status).toBe('pending')
    expect(orders[0].checkoutUrl).toBe(res.body.checkoutUrl)
  })

  test('replays a checkout for the same idempotency key', async () => {
    const app = createApp()
    const reg = await request(app).post('/api/auth/register').send({
      name: 'Bob',
      email: 'bob@example.com',
      password: 'ChangeMe123!',
    })
    const course = await makeCourse()
    const payload = {
      courseIds: [String(course._id)],
      idempotencyKey: 'checkout-key-123',
    }

    const first = await request(app)
      .post('/api/payments/checkout')
      .set('Authorization', `Bearer ${reg.body.accessToken}`)
      .send(payload)
    const second = await request(app)
      .post('/api/payments/checkout')
      .set('Authorization', `Bearer ${reg.body.accessToken}`)
      .send(payload)

    expect(first.status).toBe(201)
    expect(second.status).toBe(200)
    expect(second.body.checkoutUrl).toBe(first.body.checkoutUrl)
    expect(second.body.idempotentReplay).toBe(true)
    expect(await Order.countDocuments({})).toBe(1)
  })

  test('rejects courses in different currencies', async () => {
    const app = createApp()
    const reg = await request(app).post('/api/auth/register').send({
      name: 'Cara',
      email: 'cara@example.com',
      password: 'ChangeMe123!',
    })
    const usd = await makeCourse({ currency: 'usd' })
    const eur = await makeCourse({ currency: 'eur' })

    const res = await request(app)
      .post('/api/payments/checkout')
      .set('Authorization', `Bearer ${reg.body.accessToken}`)
      .send({ courseIds: [String(usd._id), String(eur._id)] })

    expect(res.status).toBe(400)
    expect(await Order.countDocuments({})).toBe(0)
  })

  test('fulfilment is idempotent for repeated deliveries', async () => {
    const user = await makeUser()
    const course = await makeCourse()
    const order = await makeOrder(user, course, { stripeCheckoutSessionId: 'cs_repeat' })

    const first = await handleCheckoutCompleted({ id: 'cs_repeat' })
    const second = await handleCheckoutCompleted({ id: 'cs_repeat' })

    expect(first).toEqual({ handled: true, replay: false })
    expect(second).toEqual({ handled: true, replay: true })

    const updated = await Order.findById(order._id)
    expect(updated.status).toBe('paid')
    expect(updated.paidAt).toBeTruthy()
    expect(await Enrollment.countDocuments({ userId: user._id })).toBe(1)
    expect(await Outbox.countDocuments({ dedupeKey: `receipt:${order._id}` })).toBe(1)
  })

  test('accepts a correctly signed Stripe webhook', async () => {
    process.env.STRIPE_MOCK = '0'
    process.env.STRIPE_SECRET_KEY = 'sk_test_dummy'
    process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test_secret'

    const user = await makeUser()
    const course = await makeCourse()
    await makeOrder(user, course, { stripeCheckoutSessionId: 'cs_signed' })

    const payload = JSON.stringify({
      id: 'evt_signed',
      type: 'checkout.session.completed',
      data: { object: { id: 'cs_signed', payment_status: 'paid' } },
    })
    const signature = new Stripe('sk_test_dummy').webhooks.generateTestHeaderString({
      payload,
      secret: 'whsec_test_secret',
    })

    const res = await request(createApp())
      .post('/api/webhooks/stripe')
      .set('Content-Type', 'application/json')
      .set('stripe-signature', signature)
      .send(payload)

    expect(res.status).toBe(200)
    expect((await Order.findOne({ stripeCheckoutSessionId: 'cs_signed' })).status).toBe('paid')
  })

  test('rejects a webhook with an invalid signature', async () => {
    process.env.STRIPE_MOCK = '0'
    process.env.STRIPE_SECRET_KEY = 'sk_test_dummy'
    process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test_secret'

    const payload = JSON.stringify({ id: 'evt_bad', type: 'checkout.session.completed' })

    const res = await request(createApp())
      .post('/api/webhooks/stripe')
      .set('Content-Type', 'application/json')
      .set('stripe-signature', 't=1,v1=deadbeef')
      .send(payload)

    expect(res.status).toBe(400)
  })

  test('mock webhook marks the order paid and is safe to deliver twice', async () => {
    process.env.STRIPE_MOCK = '1'
    const app = createApp()
    const user = await makeUser()
    const course = await makeCourse()
    const order = await makeOrder(user, course, { stripeCheckoutSessionId: 'cs_mock_twice' })

    const event = {
      id: 'evt_mock_twice',
      type: 'checkout.session.completed',
      data: { object: { id: 'cs_mock_twice', payment_status: 'paid' } },
    }

    const first = await request(app).post('/api/webhooks/stripe').send(event)
    const second = await request(app).post('/api/webhooks/stripe').send(event)

    expect(first.status).toBe(200)
    expect(second.status).toBe(200)
    expect(second.body.duplicate).toBe(true)
    expect((await Order.findById(order._id)).status).toBe('paid')
    expect(await Enrollment.countDocuments({ userId: user._id })).toBe(1)
    expect(await Outbox.countDocuments({ dedupeKey: `receipt:${order._id}` })).toBe(1)
  })

  test('leaves a delayed payment pending until it settles', async () => {
    process.env.STRIPE_MOCK = '1'
    const app = createApp()
    const user = await makeUser()
    const course = await makeCourse()
    await makeOrder(user, course, { stripeCheckoutSessionId: 'cs_delayed' })

    const res = await request(app).post('/api/webhooks/stripe').send({
      id: 'evt_delayed',
      type: 'checkout.session.completed',
      data: { object: { id: 'cs_delayed', payment_status: 'unpaid' } },
    })

    expect(res.status).toBe(200)
    expect(res.body.pending).toBe(true)
    expect(await Order.countDocuments({ stripeCheckoutSessionId: 'cs_delayed', status: 'pending' })).toBe(1)
  })

  test('a failed or expired session marks the order failed', async () => {
    const user = await makeUser()
    const course = await makeCourse()
    const order = await makeOrder(user, course, { stripeCheckoutSessionId: 'cs_expired' })

    const result = await handleCheckoutFailed({ id: 'cs_expired' })
    expect(result.handled).toBe(true)
    expect((await Order.findById(order._id)).status).toBe('failed')
  })

  test('outbox claims a message once and reclaims a stale lock', async () => {
    const user = await makeUser()
    const course = await makeCourse()
    const order = await makeOrder(user, course, { stripeCheckoutSessionId: 'cs_lock' })
    await handleCheckoutCompleted({ id: 'cs_lock' })

    await Outbox.updateOne(
      { dedupeKey: `receipt:${order._id}` },
      { $set: { lockedAt: new Date(), lockedBy: 'other-worker' } }
    )

    const blocked = await dispatchOutbox({ transport: { send: async () => {} } })
    expect(blocked.scanned).toBe(0)

    await Outbox.updateOne(
      { dedupeKey: `receipt:${order._id}` },
      { $set: { lockedAt: new Date(Date.now() - 120_000) } }
    )

    const reclaimed = await dispatchOutbox({ transport: { send: async () => {} } })
    expect(reclaimed.scanned).toBe(1)
    expect(reclaimed.sent).toBe(1)

    const sent = await Outbox.findOne({ dedupeKey: `receipt:${order._id}` })
    expect(sent.lockedAt).toBeNull()
    expect(sent.lockedBy).toBe('')
  })

  test('outbox retries with backoff and then sends the receipt', async () => {
    const user = await makeUser()
    const course = await makeCourse()
    const order = await makeOrder(user, course, { stripeCheckoutSessionId: 'cs_outbox' })
    await handleCheckoutCompleted({ id: 'cs_outbox' })

    const failing = {
      send: async () => {
        throw new Error('log sink down')
      },
    }
    const first = await dispatchOutbox({ transport: failing })
    expect(first).toMatchObject({ scanned: 1, sent: 0, failed: 1 })

    const pending = await Outbox.findOne({ dedupeKey: `receipt:${order._id}` })
    expect(pending.status).toBe('pending')
    expect(pending.attempts).toBe(1)
    expect(pending.lastError).toBe('log sink down')

    let delivered = null
    const success = { send: async (message) => { delivered = message } }
    const second = await dispatchOutbox({
      transport: success,
      now: new Date(Date.now() + 60_000),
    })
    expect(second).toMatchObject({ scanned: 1, sent: 1, failed: 0 })
    expect(delivered.type).toBe('order.receipt')

    const sent = await Outbox.findOne({ dedupeKey: `receipt:${order._id}` })
    expect(sent.status).toBe('sent')
    expect(sent.attempts).toBe(2)
    expect(sent.sentAt).toBeTruthy()
  })

  test('an admin refund revokes access, records the refund, and is idempotent', async () => {
    const app = createApp()
    const admin = await makeUser({ role: 'admin', email: 'refund-admin@example.com' })
    const buyer = await makeUser({ email: 'refund-buyer@example.com' })
    const course = await makeCourse()
    const order = await makeOrder(buyer, course, { stripeCheckoutSessionId: 'cs_refund' })
    await handleCheckoutCompleted({ id: 'cs_refund' })

    expect((await Enrollment.findOne({ userId: buyer._id })).status).toBe('active')

    const token = signAccessToken(admin)
    const first = await request(app)
      .post(`/api/admin/orders/${order._id}/refund`)
      .set('Authorization', `Bearer ${token}`)
      .send({})

    expect(first.status).toBe(200)
    expect(first.body.order.status).toBe('refunded')
    expect(first.body.idempotentReplay).toBe(false)

    const second = await request(app)
      .post(`/api/admin/orders/${order._id}/refund`)
      .set('Authorization', `Bearer ${token}`)
      .send({})

    expect(second.status).toBe(200)
    expect(second.body.idempotentReplay).toBe(true)

    const refunded = await Order.findById(order._id)
    expect(refunded.refundedAt).toBeTruthy()
    expect((await Enrollment.findOne({ userId: buyer._id })).status).toBe('revoked')
    expect(await Outbox.countDocuments({ dedupeKey: `refund:${order._id}` })).toBe(1)
  })

  test('a second paid order keeps access to the same course', async () => {
    const app = createApp()
    const admin = await makeUser({ role: 'admin', email: 'refund-admin-2@example.com' })
    const buyer = await makeUser({ email: 'refund-buyer-2@example.com' })
    const course = await makeCourse()
    const first = await makeOrder(buyer, course, { stripeCheckoutSessionId: 'cs_refund_a' })
    await makeOrder(buyer, course, { stripeCheckoutSessionId: 'cs_refund_b', status: 'paid' })
    await handleCheckoutCompleted({ id: 'cs_refund_a' })

    const res = await request(app)
      .post(`/api/admin/orders/${first._id}/refund`)
      .set('Authorization', `Bearer ${signAccessToken(admin)}`)
      .send({})

    expect(res.status).toBe(200)
    expect((await Enrollment.findOne({ userId: buyer._id })).status).toBe('active')
  })

  test('a pending order cannot be refunded', async () => {
    const app = createApp()
    const admin = await makeUser({ role: 'admin', email: 'refund-admin-3@example.com' })
    const buyer = await makeUser({ email: 'refund-buyer-3@example.com' })
    const course = await makeCourse()
    const order = await makeOrder(buyer, course, { stripeCheckoutSessionId: 'cs_not_paid' })

    const res = await request(app)
      .post(`/api/admin/orders/${order._id}/refund`)
      .set('Authorization', `Bearer ${signAccessToken(admin)}`)
      .send({})

    expect(res.status).toBe(409)
  })

  test('only an admin can refund an order', async () => {
    const app = createApp()
    const buyer = await makeUser({ email: 'refund-buyer-4@example.com' })
    const course = await makeCourse()
    const order = await makeOrder(buyer, course, { stripeCheckoutSessionId: 'cs_refund_forbidden' })

    const res = await request(app)
      .post(`/api/admin/orders/${order._id}/refund`)
      .set('Authorization', `Bearer ${signAccessToken(buyer)}`)
      .send({})

    expect(res.status).toBe(403)
  })
})
