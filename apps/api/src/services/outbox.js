import { Outbox } from '../models/Outbox.js'

const MAX_ATTEMPTS = 5
const BASE_BACKOFF_MS = 30_000
const MAX_BACKOFF_MS = 15 * 60_000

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
    const subject =
      message.type === 'order.receipt'
        ? 'Your LearnHub receipt'
        : `LearnHub ${message.type}`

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
        text: `Hi ${message.payload?.userName || 'there'},\n\nYour LearnHub payment of ${amount} ${message.payload?.currency || 'usd'} is confirmed.\nOrder: ${message.payload?.orderId}\n\nYou can continue from My learning.`,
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

export async function dispatchOutbox({
  limit = 20,
  now = new Date(),
  transport = defaultTransport,
} = {}) {
  const messages = await Outbox.find({
    status: 'pending',
    nextAttemptAt: { $lte: now },
  })
    .sort({ nextAttemptAt: 1 })
    .limit(limit)

  let sent = 0
  let failed = 0

  for (const message of messages) {
    try {
      await transport.send(message)
      message.status = 'sent'
      message.attempts += 1
      message.sentAt = new Date()
      message.lastError = ''
      await message.save()
      sent += 1
    } catch (error) {
      message.attempts += 1
      message.lastError = String(error?.message || error).slice(0, 500)
      if (message.attempts >= MAX_ATTEMPTS) {
        message.status = 'failed'
      } else {
        const backoff = Math.min(
          BASE_BACKOFF_MS * 2 ** (message.attempts - 1),
          MAX_BACKOFF_MS
        )
        message.nextAttemptAt = new Date(Date.now() + backoff)
      }
      await message.save()
      failed += 1
    }
  }

  return { scanned: messages.length, sent, failed }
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
