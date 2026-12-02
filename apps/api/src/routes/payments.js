import { Router } from 'express'
import { z } from 'zod'
import { requireAuth } from '../middleware/auth.js'
import { Course } from '../models/Course.js'
import { Order } from '../models/Order.js'
import { getStripe } from '../config/stripe.js'

const router = Router()

router.use(requireAuth)

const schema = z.object({
  courseIds: z.array(z.string()).min(1),
  idempotencyKey: z.string().trim().min(8).max(128).optional(),
})

const webAppUrl = (process.env.WEB_APP_URL || 'http://localhost:5173').replace(/\/$/, '')

function serializeCheckout(order, replay) {
  return {
    checkoutUrl: order.checkoutUrl,
    orderId: String(order._id),
    idempotentReplay: replay,
  }
}

router.post('/checkout', async (req, res, next) => {
  try {
    const { courseIds, idempotencyKey } = schema.parse(req.body)
    const uniqueIds = [...new Set(courseIds)]

    if (idempotencyKey) {
      const existing = await Order.findOne({
        userId: req.user._id,
        idempotencyKey,
      })
      if (existing) return res.json(serializeCheckout(existing, true))
    }

    const courses = await Course.find({ _id: { $in: uniqueIds }, published: true })
    if (courses.length !== uniqueIds.length) {
      return res.status(400).json({ error: { message: 'Invalid courses' } })
    }

    const currency = courses[0].currency
    if (courses.some((course) => course.currency !== currency)) {
      return res.status(400).json({ error: { message: 'Courses must share a currency' } })
    }

    const stripe = getStripe()
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      client_reference_id: String(req.user._id),
      line_items: courses.map((course) => ({
        quantity: 1,
        price_data: {
          currency: course.currency,
          unit_amount: course.priceCents,
          product_data: {
            name: course.title,
            description: course.description,
          },
        },
      })),
      success_url: `${webAppUrl}/my-courses?success=1&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${webAppUrl}/courses?canceled=1`,
      metadata: {
        userId: String(req.user._id),
        courseIds: courses.map((course) => String(course._id)).join(','),
      },
    })

    let order
    try {
      order = await Order.create({
        userId: req.user._id,
        stripeCheckoutSessionId: session.id,
        checkoutUrl: session.url || '',
        ...(idempotencyKey ? { idempotencyKey } : {}),
        amountTotalCents: session.amount_total ?? courses.reduce((sum, c) => sum + c.priceCents, 0),
        currency: session.currency || currency,
        status: 'pending',
        items: courses.map((course) => ({
          courseId: course._id,
          priceCents: course.priceCents,
        })),
      })
    } catch (error) {
      if (error?.code === 11000 && idempotencyKey) {
        const existing = await Order.findOne({
          userId: req.user._id,
          idempotencyKey,
        })
        if (existing) return res.json(serializeCheckout(existing, true))
      }
      throw error
    }

    res.status(201).json(serializeCheckout(order, false))
  } catch (error) {
    next(error)
  }
})

export default router
