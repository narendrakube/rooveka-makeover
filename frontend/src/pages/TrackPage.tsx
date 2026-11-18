import { useState, type FormEvent } from 'react'
import { MagnifyingGlass, Package, Truck } from '@phosphor-icons/react'
import { ErrorBanner } from '../components/ui'
import { lookupOrder } from '../lib/api'
import { formatINR } from '../lib/format'
import type { Order, OrderStatus } from '../lib/types'

const STATUS_FLOW: OrderStatus[] = ['Pending', 'Dispatched', 'Delivered']

export function TrackPage() {
  const [orderId, setOrderId] = useState('')
  const [email, setEmail] = useState('')
  const [order, setOrder] = useState<Order | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setError('')
    setOrder(null)

    const id = orderId.trim()
    const mail = email.trim().toLowerCase()
    if (!id || !mail) {
      setError('Please enter both your order ID and the email used at checkout.')
      return
    }

    setLoading(true)
    try {
      const data = await lookupOrder(id, mail)
      setOrder(data)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not find that order. Check the ID and email and try again.',
      )
    } finally {
      setLoading(false)
    }
  }

  const stepIndex = order ? STATUS_FLOW.indexOf(order.status) : -1

  return (
    <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
      <div className="text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-accent">
          Order tracking
        </p>
        <h1 className="mt-3 text-4xl text-primary">Where’s my chocolate?</h1>
        <p className="mt-3 text-muted-ink">
          Enter your order ID (like <span className="font-mono font-semibold">ROOV-123456</span>)
          and the email address you used at checkout.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="card mt-8 p-6" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="field-label">Order ID</span>
            <input
              className="input font-mono"
              value={orderId}
              onChange={(e) => setOrderId(e.target.value)}
              placeholder="ROOV-123456"
              autoComplete="off"
            />
          </label>
          <label className="block">
            <span className="field-label">Email address</span>
            <input
              className="input"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
            />
          </label>
        </div>
        <button type="submit" disabled={loading} className="btn-primary mt-5 w-full sm:w-auto">
          {loading ? (
            'Looking up…'
          ) : (
            <>
              <MagnifyingGlass size={16} aria-hidden="true" /> Track order
            </>
          )}
        </button>
      </form>

      {error && (
        <div className="mt-6">
          <ErrorBanner message={error} />
        </div>
      )}

      {order && (
        <div className="card mt-8 p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-sm font-semibold uppercase tracking-widest text-muted-ink">
                Order
              </p>
              <h2 className="font-mono text-2xl font-bold text-primary">{order.orderId}</h2>
              <p className="mt-1 text-sm text-muted-ink">{order.createdAt}</p>
            </div>
            <span
              className={`chip ${
                order.status === 'Cancelled'
                  ? 'bg-danger text-white'
                  : order.status === 'Delivered'
                    ? 'bg-success text-white'
                    : 'bg-accent-soft text-accent'
              }`}
            >
              {order.status}
            </span>
          </div>

          {/* Status timeline */}
          <div className="mt-8 flex items-center justify-between">
            {STATUS_FLOW.map((step, index) => {
              const done = stepIndex >= index
              const cancelled = order.status === 'Cancelled'
              return (
                <div key={step} className="relative flex flex-1 flex-col items-center">
                  {index > 0 && (
                    <span
                      className={`absolute right-1/2 top-4 h-0.5 w-full ${
                        done && !cancelled ? 'bg-success' : 'bg-line'
                      }`}
                      aria-hidden="true"
                    />
                  )}
                  <span
                    className={`relative z-10 flex h-8 w-8 items-center justify-center rounded-full border-2 text-xs font-bold ${
                      cancelled
                        ? index === 0
                          ? 'border-danger bg-danger text-white'
                          : 'border-line bg-surface text-muted-ink line-through'
                        : done
                          ? 'border-success bg-success text-white'
                          : 'border-line bg-surface text-muted-ink'
                    }`}
                  >
                    {index + 1}
                  </span>
                  <span
                    className={`mt-2 text-xs font-semibold sm:text-sm ${
                      done && !cancelled ? 'text-ink' : 'text-muted-ink'
                    }`}
                  >
                    {step}
                  </span>
                </div>
              )
            })}
          </div>

          {order.status === 'Cancelled' && (
            <p className="mt-4 rounded-lg bg-danger/5 p-3 text-center text-sm font-semibold text-danger">
              This order was cancelled. If you already paid, our team will reach out about the
              refund.
            </p>
          )}

          <div className="mt-8 grid gap-6 border-t border-line/60 pt-6 sm:grid-cols-2">
            <div>
              <h3 className="text-sm font-semibold uppercase tracking-widest text-muted-ink">
                Delivering to
              </h3>
              <p className="mt-2 font-semibold text-ink">{order.customerName}</p>
              <p className="text-sm text-muted-ink">
                {order.address}, {order.city}, {order.state} {order.pincode}
              </p>
              <p className="text-sm text-muted-ink">{order.email}</p>
            </div>
            <div>
              <h3 className="text-sm font-semibold uppercase tracking-widest text-muted-ink">
                Payment
              </h3>
              <p className="mt-2 font-semibold capitalize text-ink">
                {order.paymentMethod === 'cod' ? 'Cash on delivery' : order.paymentMethod}
              </p>
              <p className="text-sm text-muted-ink">
                Total {formatINR(order.totalAmount)} (shipping{' '}
                {order.shippingCost === 0 ? 'free' : formatINR(order.shippingCost)})
              </p>
            </div>
          </div>

          <ul className="mt-6 space-y-4 border-t border-line/60 pt-6">
            {order.items.map((item) => (
              <li key={item.id} className="flex items-center gap-4">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
                  <Package size={16} aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink">{item.name}</p>
                  <p className="text-xs text-muted-ink">
                    {item.selectedSize} · Qty {item.quantity}
                  </p>
                </div>
                <span className="text-sm font-semibold text-ink">
                  {item.price === 0 ? 'Free' : formatINR(item.price * item.quantity)}
                </span>
              </li>
            ))}
          </ul>

          <p className="mt-6 flex items-center gap-2 text-sm text-muted-ink">
            <Truck size={16} className="text-accent" aria-hidden="true" />
            Dispatch usually happens on the next working day. Need help? Call the Rooveka store.
          </p>
        </div>
      )}
    </div>
  )
}
