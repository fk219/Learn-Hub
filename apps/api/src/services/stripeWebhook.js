import { Enrollment } from '../models/Enrollment.js'
import { Order } from '../models/Order.js'
import { User } from '../models/User.js'
import { enqueueOutbox } from './outbox.js'

async function ensureEnrollments(order) {
  for (const item of order.items) {
    try {
      await Enrollment.updateOne(
        { userId: order.userId, courseId: item.courseId },
        { $setOnInsert: { status: 'active' } },
        { upsert: true }
      )
    } catch (error) {
      // A concurrent delivery may insert the same enrollment first. The unique
      // (userId, courseId) index is the source of truth; anything else is real.
      if (error?.code !== 11000) throw error
    }
  }
}

async function ensureReceipt(order) {
  const user = await User.findById(order.userId).lean()
  await enqueueOutbox({
    type: 'order.receipt',
    dedupeKey: `receipt:${order._id}`,
    payload: {
      orderId: String(order._id),
      userId: String(order.userId),
      userEmail: user?.email || '',
      userName: user?.name || '',
      amountTotalCents: order.amountTotalCents,
      currency: order.currency,
      courseIds: order.items.map((item) => String(item.courseId)),
    },
  })
}

export async function handleCheckoutCompleted(session) {
  const order = await Order.findOne({ stripeCheckoutSessionId: session.id })
  if (!order) return { handled: false, reason: 'order-not-found' }

  const paymentIntentId =
    typeof session.payment_intent === 'string'
      ? session.payment_intent
      : session.payment_intent?.id || ''

  const wasPaid = order.status === 'paid'
  let current = order

  if (!wasPaid) {
    current = await Order.findOneAndUpdate(
      { _id: order._id, status: { $ne: 'paid' } },
      {
        $set: {
          status: 'paid',
          paidAt: new Date(),
          ...(paymentIntentId ? { stripePaymentIntentId: paymentIntentId } : {}),
        },
      },
      { new: true }
    )
    if (!current) {
      current = await Order.findById(order._id)
    }
  } else if (paymentIntentId && !current.stripePaymentIntentId) {
    current = await Order.findByIdAndUpdate(
      current._id,
      { $set: { stripePaymentIntentId: paymentIntentId } },
      { new: true }
    )
  }

  // Re-running the fulfilment body repairs a delivery that crashed after the
  // status write but before the enrollments or the receipt were written.
  await ensureEnrollments(current)
  await ensureReceipt(current)

  return { handled: true, replay: wasPaid }
}

export async function handleCheckoutFailed(session) {
  const result = await Order.updateOne(
    { stripeCheckoutSessionId: session.id, status: 'pending' },
    { $set: { status: 'failed' } }
  )
  return { handled: result.modifiedCount > 0 }
}
