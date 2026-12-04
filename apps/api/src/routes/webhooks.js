import express from 'express'
import { Router } from 'express'
import { getStripe } from '../config/stripe.js'
import {
  handleCheckoutCompleted,
  handleCheckoutFailed,
} from '../services/stripeWebhook.js'
import { claimEvent, failEvent, finishEvent } from '../services/webhookLedger.js'

const router = Router()

const PAID_EVENTS = new Set([
  'checkout.session.completed',
  'checkout.session.async_payment_succeeded',
])

const FAILED_EVENTS = new Set([
  'checkout.session.async_payment_failed',
  'checkout.session.expired',
])

router.post('/stripe', express.raw({ type: 'application/json' }), async (req, res, next) => {
  try {
    const isMock = process.env.STRIPE_MOCK === '1'
    let event

    if (isMock) {
      try {
        event = JSON.parse(req.body.toString('utf8'))
      } catch {
        return res.status(400).json({ error: { message: 'Invalid JSON body' } })
      }
    } else {
      const signature = req.get('stripe-signature')
      if (!signature) return res.status(400).send('Missing signature')
      const secret = process.env.STRIPE_WEBHOOK_SECRET
      if (!secret) return res.status(500).send('Missing webhook secret')
      try {
        event = getStripe().webhooks.constructEvent(req.body, signature, secret)
      } catch {
        return res.status(400).send('Invalid signature')
      }
    }

    const claim = await claimEvent(event)
    if (!claim.claimed) {
      return res.json({
        received: true,
        duplicate: Boolean(claim.duplicate),
        inProgress: Boolean(claim.inProgress),
      })
    }

    try {
      if (PAID_EVENTS.has(event.type)) {
        // Delayed payment methods fire checkout.session.completed before the
        // money settles. Wait for checkout.session.async_payment_succeeded.
        if (event.data?.object?.payment_status === 'unpaid') {
          await finishEvent(claim.ledger, { status: 'ignored', result: { pending: true } })
          return res.json({ received: true, pending: true })
        }

        const result = await handleCheckoutCompleted(event.data.object)
        await finishEvent(claim.ledger, { status: 'handled', result })
        return res.json({ received: true, ...result })
      }

      if (FAILED_EVENTS.has(event.type)) {
        const result = await handleCheckoutFailed(event.data.object)
        await finishEvent(claim.ledger, { status: 'handled', result })
        return res.json({ received: true, ...result })
      }

      await finishEvent(claim.ledger, { status: 'ignored' })
      res.json({ received: true, ignored: true })
    } catch (error) {
      await failEvent(claim.ledger, error)
      throw error
    }
  } catch (error) {
    next(error)
  }
})

export default router
