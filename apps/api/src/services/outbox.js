import { Outbox } from '../models/Outbox.js'

const MAX_ATTEMPTS = 5
const BASE_BACKOFF_MS = 30_000
const MAX_BACKOFF_MS = 15 * 60_000
const LOCK_MS = 60_000

const logTransport = {
  async send(message) {
    process.stdout.write(
      `[outbox] ${message.type} ${message.dedupeKey} ${JSON.stringify(message.payload)}\n`
    )
  },
}

export const resendTransport = {
  async send(message) {
    const to = message.payload?.userEmail
    const apiKey = process.env.RESEND_API_KEY

    if (!apiKey || !to) {
      await logTransport.send(message)
      return
    }

    const amount = ((message.payload?.amountTotalCents || 0) / 100).toFixed(2)
    const refund = message.type === 'order.refunded'
    const subject = refund
      ? 'Your LearnHub refund'
      : message.type === 'order.receipt'
        ? 'Your LearnHub receipt'
        : `LearnHub ${message.type}`
    const body = refund
      ? `Hi ${message.payload?.userName || 'there'},\n\nYour LearnHub payment of ${amount} ${message.payload?.currency || 'usd'} was refunded.\nOrder: ${message.payload?.orderId}\n\nAccess to the refunded courses has been removed.`
      : `Hi ${message.payload?.userName || 'there'},\n\nYour LearnHub payment of ${amount} ${message.payload?.currency || 'usd'} is confirmed.\nOrder: ${message.payload?.orderId}\n\nYou can continue from My learning.`

    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM || 'no-reply@furqankhan.dev',
        to: [to],
        subject,
        text: body,
        ...(process.env.EMAIL_REPLY_TO ? { reply_to: process.env.EMAIL_REPLY_TO } : {}),
      }),
    })

    if (!response.ok) {
      const detail = await response.text().catch(() => '')
      throw new Error(`Resend email failed (${response.status}): ${detail.slice(0, 200)}`)
    }
  },
}

const defaultTransport =
  process.env.EMAIL_TRANSPORT === 'resend' ? resendTransport : logTransport

const workerId = `${process.pid}:${Math.random().toString(36).slice(2, 10)}`

export async function enqueueOutbox({ type, dedupeKey, payload }) {
  await Outbox.updateOne(
    { dedupeKey },
    {
      $setOnInsert: {
        type,
        dedupeKey,
        payload,
        status: 'pending',
        attempts: 0,
        nextAttemptAt: new Date(),
      },
    },
    { upsert: true }
  )
}

/**
 * Atomically claim one due message. A second worker skips a message that is
 * already locked. A crashed worker's lock expires after LOCK_MS so the message
 * is retried instead of being stranded.
 */
async function claimNext(now) {
  const staleBefore = new Date(now.getTime() - LOCK_MS)
  return Outbox.findOneAndUpdate(
    {
      status: 'pending',
      nextAttemptAt: { $lte: now },
      $or: [{ lockedAt: null }, { lockedAt: { $lte: staleBefore } }],
    },
    { $set: { lockedAt: now, lockedBy: workerId } },
    { sort: { nextAttemptAt: 1 }, new: true }
  )
}

async function release(message, update) {
  await Outbox.updateOne(
    { _id: message._id, lockedBy: workerId },
    { $set: { ...update, lockedAt: null, lockedBy: '' } }
  )
}

export async function dispatchOutbox({
  limit = 20,
  now = new Date(),
  transport = defaultTransport,
} = {}) {
  let scanned = 0
  let sent = 0
  let failed = 0

  while (scanned < limit) {
    const message = await claimNext(now)
    if (!message) break
    scanned += 1

    try {
      await transport.send(message)
      await release(message, {
        status: 'sent',
        attempts: message.attempts + 1,
        sentAt: new Date(),
        lastError: '',
      })
      sent += 1
    } catch (error) {
      const attempts = message.attempts + 1
      const update = {
        attempts,
        lastError: String(error?.message || error).slice(0, 500),
      }

      if (attempts >= MAX_ATTEMPTS) {
        update.status = 'failed'
      } else {
        update.nextAttemptAt = new Date(
          Date.now() + Math.min(BASE_BACKOFF_MS * 2 ** (attempts - 1), MAX_BACKOFF_MS)
        )
      }

      await release(message, update)
      failed += 1
    }
  }

  return { scanned, sent, failed }
}

export function startOutboxWorker({ intervalMs = 15_000 } = {}) {
  const timer = setInterval(() => {
    dispatchOutbox().catch((error) => {
      process.stderr.write(`[outbox] dispatch failed: ${error?.message || error}\n`)
    })
  }, intervalMs)
  timer.unref()
  return () => clearInterval(timer)
}
