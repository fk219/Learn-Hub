import mongoose from 'mongoose'

const OutboxSchema = new mongoose.Schema(
  {
    type: { type: String, required: true },
    dedupeKey: { type: String, required: true, unique: true },
    payload: { type: mongoose.Schema.Types.Mixed, required: true },
    status: {
      type: String,
      required: true,
      enum: ['pending', 'sent', 'failed'],
      default: 'pending',
    },
    attempts: { type: Number, required: true, default: 0 },
    lastError: { type: String, default: '' },
    nextAttemptAt: { type: Date, required: true, default: Date.now },
    lockedAt: { type: Date, default: null },
    lockedBy: { type: String, default: '' },
    sentAt: { type: Date, default: null },
  },
  { timestamps: true }
)

OutboxSchema.index({ status: 1, nextAttemptAt: 1 })

export const Outbox = mongoose.model('Outbox', OutboxSchema)
