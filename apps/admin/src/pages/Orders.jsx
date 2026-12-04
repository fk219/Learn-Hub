import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/apiClient'

function money(cents) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format((cents || 0) / 100)
}

export default function Orders() {
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [refunding, setRefunding] = useState('')
  const [notice, setNotice] = useState('')
  const [actionError, setActionError] = useState('')

  useEffect(() => {
    apiFetch('/api/admin/orders')
      .then((result) => setOrders(result.items || []))
      .catch(() => setError('The order records could not be loaded.'))
      .finally(() => setLoading(false))
  }, [])

  const refund = async (id) => {
    setRefunding(id)
    setNotice('')
    setActionError('')
    try {
      const result = await apiFetch(`/api/admin/orders/${id}/refund`, {
        method: 'POST',
        body: JSON.stringify({}),
      })
      setOrders((current) =>
        current.map((order) =>
          order._id === id ? { ...order, status: result.order.status } : order
        )
      )
      setNotice(
        result.idempotentReplay
          ? 'That order was already refunded. No second refund was sent.'
          : 'Refund recorded. Enrollment access was revoked and the buyer notice is queued.'
      )
    } catch (err) {
      setActionError(err.message || 'The refund could not be processed.')
    } finally {
      setRefunding('')
    }
  }

  return (
    <div className="admin-page">
      <header className="border-b border-line pb-8">
        <p className="eyebrow">Course ledger / Payments</p>
        <h1 className="admin-title mt-4">Orders.</h1>
        <p className="mt-3 max-w-lg text-sm leading-relaxed text-muted">
          Paid orders can be refunded here. The refund revokes the enrollment unless another paid
          order still covers the same course, and queues a buyer notice through the outbox.
        </p>
      </header>

      {(notice || actionError) && (
        <div className="mt-6 border border-line bg-paper px-5 py-4" role="status">
          <p className={actionError ? 'text-sm text-[#B0413E]' : 'text-sm text-ink'}>
            {actionError || notice}
          </p>
        </div>
      )}

      {error ? (
        <div className="mt-8 surface p-8">
          <p className="font-display text-2xl">The orders are unavailable.</p>
          <p className="mt-2 text-sm text-muted">{error}</p>
        </div>
      ) : loading ? (
        <div className="mt-6 space-y-2">
          {Array.from({ length: 2 }).map((_, index) => <div key={index} className="h-20 animate-pulse border border-line bg-paper" />)}
        </div>
      ) : orders.length === 0 ? (
        <div className="mt-8 border border-line bg-paper px-6 py-16 text-center">
          <p className="eyebrow">No payments</p>
          <p className="mt-4 font-display text-3xl">Nothing has been charged.</p>
          <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-muted">
            A learner can preview-enroll directly for the demo. Paid courses run through the
            checkout page and appear here once the payment settles.
          </p>
        </div>
      ) : (
        <div className="mt-6">
          <div className="hidden grid-cols-[1fr_1.2fr_7rem_6rem_7rem] gap-4 border-b border-line pb-3 font-mono text-[9px] uppercase tracking-[0.12em] text-muted md:grid">
            <span>Customer</span>
            <span>Courses</span>
            <span>Amount</span>
            <span>Status</span>
            <span>Action</span>
          </div>
          {orders.map((order) => (
            <div key={order._id} className="grid gap-2 border-b border-line py-4 md:grid-cols-[1fr_1.2fr_7rem_6rem_7rem] md:items-center md:gap-4">
              <div>
                <p className="text-sm text-ink">{order.userId?.name || order.userId?.email || 'Unknown learner'}</p>
                <p className="font-mono text-[8px] uppercase tracking-[0.1em] text-muted">
                  {order.createdAt ? new Date(order.createdAt).toLocaleDateString() : ''}
                </p>
              </div>
              <p className="truncate text-sm text-muted">
                {(order.items || []).map((item) => item.courseId?.title || 'Course').join(', ')}
              </p>
              <p className="font-mono text-sm tabular-nums">{money(order.amountTotalCents)}</p>
              <span className={order.status === 'paid' ? 'badge-acid w-fit' : 'badge w-fit'}>{order.status}</span>
              <div>
                {order.status === 'paid' ? (
                  <button
                    type="button"
                    onClick={() => void refund(order._id)}
                    disabled={refunding === order._id}
                    className="border border-line px-3 py-2 font-mono text-[9px] uppercase tracking-[0.12em] text-ink transition-colors hover:border-ink disabled:opacity-50"
                  >
                    {refunding === order._id ? 'Refunding…' : 'Refund'}
                  </button>
                ) : (
                  <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-muted">—</span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
