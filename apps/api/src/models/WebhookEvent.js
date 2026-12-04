import mongoose from 'mongoose'

const WebhookEventSchema = new mongoose.Schema(
  {
    provider: { type: String, required: true, default: 'stripe' },
    eventId: { type: String, required: true },
    type: { type: String, required: true },
    status: {
      type: String,
      required: true,
      enum: ['processing', 'handled', 'ignored', 'failed'],
      default: 'processing',
    },
    result: { type: mongoose.Schema.Types.Mixed, default: null },
    error: { type: String, default: '' },
  },
  { timestamps: true }
)

WebhookEventSchema.index({ provider: 1, eventId: 1 }, { unique: true })
WebhookEventSchema.index({ createdAt: -1 })

export const WebhookEvent = mongoose.model('WebhookEvent', WebhookEventSchema)
