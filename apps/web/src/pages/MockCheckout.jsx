import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { FaArrowLeft, FaLock } from 'react-icons/fa6'
import { apiFetch } from '../lib/apiClient'

export default function MockCheckout() {
  const { sessionId } = useParams()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const settle = async () => {
    setBusy(true)
    setError('')
    try {
      await apiFetch('/api/webhooks/stripe', {
        method: 'POST',
        body: JSON.stringify({
          id: `evt_mock_${sessionId}`,
          type: 'checkout.session.completed',
          data: { object: { id: sessionId, payment_status: 'paid' } },
        }),
      })
      navigate('/my-courses?success=1', { replace: true })
    } catch (err) {
      setError(err.message || 'The test payment could not be settled.')
      setBusy(false)
    }
  }

  return (
    <div className="bg-chalk">
      <section className="container-studio py-14 lg:py-20">
        <Link
          to="/courses"
          className="inline-flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.14em] text-muted transition-colors hover:text-ink"
        >
          <FaArrowLeft className="h-3 w-3" aria-hidden="true" />
          Back to the catalogue
        </Link>

        <div className="mt-10 grid gap-10 lg:grid-cols-12 lg:gap-14">
          <div className="lg:col-span-7">
            <p className="eyebrow">Simulated checkout</p>
            <h1 className="mt-5 max-w-[14ch] font-display text-[clamp(2.8rem,7vw,5.4rem)] font-semibold leading-[0.9] tracking-[-0.055em] text-ink">
              The test till.
            </h1>
            <p className="mt-6 max-w-xl text-base leading-relaxed text-muted">
              This page stands in for Stripe&apos;s hosted checkout while the API runs with
              <span className="font-mono text-xs text-ink"> STRIPE_MOCK=1</span>. No card is collected
              and no money moves. Completing the payment sends the same signed-shape webhook the real
              integration uses, so fulfilment, enrollment, the receipt outbox, and the refund path are
              all exercised.
            </p>

            <dl className="mt-8 grid max-w-md gap-3 border-t border-line pt-6 text-sm">
              <div className="flex justify-between gap-6">
                <dt className="text-muted">Checkout session</dt>
                <dd className="break-all font-mono text-[11px] text-ink">{sessionId}</dd>
              </div>
              <div className="flex justify-between gap-6">
                <dt className="text-muted">Mode</dt>
                <dd className="font-mono text-[11px] uppercase tracking-[0.1em] text-ink">Test</dd>
              </div>
            </dl>
          </div>

          <div className="lg:col-span-5">
            <div className="surface p-6 sm:p-8">
              <div className="flex items-center justify-between">
                <p className="eyebrow">Payment</p>
                <FaLock className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
              </div>

              <div className="mt-6 flex items-center justify-between border-y border-line py-4">
                <span className="text-sm text-muted">Test card</span>
                <span className="font-mono text-sm tracking-[0.18em] text-ink">4242 4242</span>
              </div>

              <p className="mt-4 text-xs leading-relaxed text-muted">
                A successful event marks the order paid, creates the enrollment, and queues the
                receipt. Refund the order from the admin ledger to reverse it.
              </p>

              {error && (
                <p className="mt-4 text-sm text-[#B0413E]" role="alert">{error}</p>
              )}

              <button
                type="button"
                onClick={() => void settle()}
                disabled={busy}
                className="btn-primary mt-6 w-full disabled:opacity-50"
              >
                {busy ? 'Settling the test payment…' : 'Complete test payment'}
              </button>

              <p className="mt-4 text-center font-mono text-[8px] uppercase leading-relaxed tracking-[0.12em] text-muted">
                Demo checkout · No card · No charge
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
