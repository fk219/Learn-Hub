import { WebhookEvent } from '../models/WebhookEvent.js'

const STALE_PROCESSING_MS = 60_000

/**
 * Claim an incoming webhook event exactly once. Duplicate deliveries return
 * the previous result instead of re-running fulfilment. A failed or stale
 * processing row can be retried, which is what Stripe expects when it retries
 * a 5xx response.
 */
export async function claimEvent(event, now = new Date()) {
  if (!event?.id) return { claimed: true, ledger: null }

  const filter = { provider: 'stripe', eventId: event.id }
  let ledger = await WebhookEvent.findOne(filter)

  if (!ledger) {
    try {
      ledger = await WebhookEvent.create({
        provider: 'stripe',
        eventId: event.id,
        type: event.type || 'unknown',
        status: 'processing',
      })
      return { claimed: true, ledger }
    } catch (error) {
      if (error?.code !== 11000) throw error
      ledger = await WebhookEvent.findOne(filter)
    }
  }

  if (ledger.status === 'handled' || ledger.status === 'ignored') {
    return { claimed: false, duplicate: true, ledger }
  }

  if (
    ledger.status === 'processing' &&
    now.getTime() - new Date(ledger.updatedAt).getTime() < STALE_PROCESSING_MS
  ) {
    return { claimed: false, inProgress: true, ledger }
  }

  ledger.status = 'processing'
  ledger.type = event.type || ledger.type
  ledger.error = ''
  await ledger.save()
  return { claimed: true, ledger }
}

export async function finishEvent(ledger, { status, result = null }) {
  if (!ledger) return
  ledger.status = status
  ledger.result = result
  ledger.error = ''
  await ledger.save()
}

export async function failEvent(ledger, error) {
  if (!ledger) return
  ledger.status = 'failed'
  ledger.error = String(error?.message || error).slice(0, 500)
  await ledger.save()
}
