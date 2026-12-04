import mongoose from 'mongoose'
import { getStripe } from '../config/stripe.js'
import { Enrollment } from '../models/Enrollment.js'
import { Order } from '../models/Order.js'
import { User } from '../models/User.js'
import { enqueueOutbox } from './outbox.js'

const httpError = (statusCode, message) => {
  const error = new Error(message)
  error.statusCode = statusCode
  return error
}

async function refundWithStripe(order) {
  if (process.env.STRIPE_MOCK === '1') return

  if (!order.stripePaymentIntentId) {
    throw httpError(409, 'This order has no Stripe payment reference to refund')
  }

  const stripe = getStripe()
  await stripe.refunds.create(
    { payment_intent: order.stripePaymentIntentId },
    { idempotencyKey: `refund:${order._id}` }
  )
}

async function revokeUnpaidAccess(order) {
  for (const item of order.items) {
    // A learner may have bought the same course in another, still-paid order.
    const covered = await Order.exists({
      _id: { $ne: order._id },
      userId: order.userId,
      status: 'paid',
      'items.courseId': item.courseId,
    })
    if (covered) continue

    await Enrollment.updateOne(
      { userId: order.userId, courseId: item.courseId, status: 'active' },
      { $set: { status: 'revoked' } }
    )
  }
}

export async function refundOrder(orderId) {
  if (!mongoose.isValidObjectId(orderId)) throw httpError(404, 'Order not found')

  const order = await Order.findById(orderId)
  if (!order) throw httpError(404, 'Order not found')

  if (order.status === 'refunded') {
    return { order, idempotentReplay: true }
  }
  if (order.status !== 'paid') {
    throw httpError(409, `Only paid orders can be refunded; this one is ${order.status}`)
  }

  await refundWithStripe(order)

  const now = new Date()
  const updated = await Order.findOneAndUpdate(
    { _id: order._id, status: 'paid' },
    { $set: { status: 'refunded', refundedAt: now } },
    { new: true }
  )

  if (!updated) {
    const latest = await Order.findById(order._id)
    if (latest?.status === 'refunded') {
      return { order: latest, idempotentReplay: true }
    }
    throw httpError(409, 'Order changed while the refund was being processed')
  }

  await revokeUnpaidAccess(updated)

  const user = await User.findById(updated.userId).lean()
  await enqueueOutbox({
    type: 'order.refunded',
    dedupeKey: `refund:${updated._id}`,
    payload: {
      orderId: String(updated._id),
      userId: String(updated.userId),
      userEmail: user?.email || '',
      userName: user?.name || '',
      amountTotalCents: updated.amountTotalCents,
      currency: updated.currency,
      courseIds: updated.items.map((item) => String(item.courseId)),
    },
  })

  return { order: updated, idempotentReplay: false }
}
