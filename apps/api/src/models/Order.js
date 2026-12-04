import mongoose from 'mongoose'

const OrderSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'User' },
    stripeCheckoutSessionId: { type: String, required: true, unique: true },
    stripePaymentIntentId: { type: String, default: '' },
    checkoutUrl: { type: String, default: '' },
    idempotencyKey: { type: String, default: null },
    amountTotalCents: { type: Number, required: true, min: 0 },
    currency: { type: String, required: true },
    status: { type: String, required: true, enum: ['pending', 'paid', 'failed', 'refunded'], default: 'pending' },
    paidAt: { type: Date, default: null },
    refundedAt: { type: Date, default: null },
    items: [
      {
        courseId: { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'Course' },
        priceCents: { type: Number, required: true, min: 0 },
      },
    ],
  },
  { timestamps: true }
)

OrderSchema.index({ userId: 1, createdAt: -1 })
OrderSchema.index({ status: 1, createdAt: -1 })
OrderSchema.index(
  { userId: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: 'string' } },
    name: 'user_order_idempotency',
  }
)

export const Order = mongoose.model('Order', OrderSchema)
