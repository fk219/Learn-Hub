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
  transport = logTransport,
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
