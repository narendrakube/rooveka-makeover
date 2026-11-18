import { useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { CheckCircle, Package, Truck } from '@phosphor-icons/react'
import { ProductMedia } from '../components/ProductMedia'
import { ErrorBanner } from '../components/ui'
import { lookupOrder } from '../lib/api'
import { formatINR } from '../lib/format'
import type { Order, OrderStatus } from '../lib/types'

const STATUS_FLOW: OrderStatus[] = ['Pending', 'Dispatched', 'Delivered']

export function ConfirmationPage() {
  const { orderId } = useParams<{ orderId: string }>()
  const location = useLocation()
  const state = location.state as { orderId?: string; email?: string } | null

  const email = state?.email ?? ''
  const [order, setOrder] = useState<Order | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(!!(orderId && email))

  useEffect(() => {
    if (!orderId || !email) return
    let cancelled = false
    setLoading(true)
    lookupOrder(orderId, email)
      .then((data) => {
        if (!cancelled) setOrder(data)
      })
      .catch((err: unknown) => {
        if (!cancelled)
          setError(err instanceof Error ? err.message : 'Could not load your order.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [orderId, email])

  const stepIndex = order ? STATUS_FLOW.indexOf(order.status) : -1

  return (
    <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
      <div className="text-center">
        <CheckCircle size={56} className="mx-auto text-success" aria-hidden="true" />
        <h1 className="mt-4 text-4xl text-primary">Order confirmed</h1>
        <p className="mt-3 text-muted-ink">
          {orderId ? (
            <>
              Order <span className="font-semibold text-ink">{orderId}</span> has been received.
            </>
          ) : (
            'Your order has been received.'
          )}
        </p>
        <p className="mt-1 text-sm text-muted-ink">
          We’ve emailed your confirmation. You can check status anytime on the Track page.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link to="/track" className="btn-primary">
            Track this order
          </Link>
          <Link to="/shop" className="btn-secondary">
            Continue shopping
          </Link>
        </div>
      </div>

      {!orderId && (
        <div className="mt-8">
          <ErrorBanner message="Missing order details — use the Track page with your order ID and email." />
        </div>
      )}

      {orderId && email && loading && (
        <div className="card mt-8 animate-pulse" aria-hidden="true">
          <div className="h-40 bg-muted" />
        </div>
      )}

      {error && (
        <div className="mt-8">
          <ErrorBanner
            message={error}
            onRetry={() => window.location.reload()}
          />
          <p className="mt-4 text-center text-sm text-muted-ink">
            You can also look it up any time on the{' '}
            <Link to="/track" className="font-semibold text-accent underline">
              Track page
            </Link>
            .
          </p>
        </div>
      )}

      {order && (
        <div className="card mt-10 p-6 sm:p-8">
          {/* Status timeline */}
          <div className="flex items-center justify-between">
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
                      cancelled ? 'text-muted-ink' : done ? 'text-ink' : 'text-muted-ink'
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
              This order has been cancelled.
            </p>
          )}

          {/* Summary */}
          <div className="mt-8 grid gap-6 border-t border-line/60 pt-6 sm:grid-cols-2">
            <div>
              <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-ink">
                Order
              </h2>
              <p className="mt-2 font-semibold text-ink">{order.orderId}</p>
              <p className="text-sm text-muted-ink">{order.createdAt}</p>
              <p className="mt-1 text-sm capitalize text-muted-ink">
                Payment: {order.paymentMethod === 'cod' ? 'Cash on delivery' : order.paymentMethod.toUpperCase()}
              </p>
            </div>
            <div>
              <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-ink">
                Delivering to
              </h2>
              <p className="mt-2 font-semibold text-ink">{order.customerName}</p>
              <p className="text-sm text-muted-ink">
                {order.address}, {order.city}, {order.state} {order.pincode}
              </p>
              <p className="text-sm text-muted-ink">{order.phone}</p>
              <p className="text-sm text-muted-ink">{order.email}</p>
            </div>
          </div>

          {/* Items */}
          <ul className="mt-6 space-y-4 border-t border-line/60 pt-6">
            {order.items.map((item) => (
              <li key={item.id} className="flex items-center gap-4">
                <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-muted">
                  <ProductMedia
                    images={[]}
                    name={item.name}
                    imageTag={item.imageTag}
                    className="h-16 w-16"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-ink">{item.name}</p>
                  <p className="text-sm text-muted-ink">
                    {item.selectedSize} · Qty {item.quantity}
                  </p>
                </div>
                <span className="font-semibold text-ink">
                  {item.price === 0 ? 'Free' : formatINR(item.price * item.quantity)}
                </span>
              </li>
            ))}
          </ul>

          <dl className="mt-6 space-y-2 border-t border-line/60 pt-4 text-sm">
            <div className="flex justify-between">
              <dt className="text-muted-ink">Subtotal</dt>
              <dd className="font-semibold text-ink">{formatINR(order.subtotal)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-ink">Shipping</dt>
              <dd className="font-semibold text-ink">
                {order.shippingCost === 0 ? 'Free' : formatINR(order.shippingCost)}
              </dd>
            </div>
            <div className="flex justify-between text-base">
              <dt className="font-bold text-primary">Total</dt>
              <dd className="font-bold text-primary">{formatINR(order.totalAmount)}</dd>
            </div>
          </dl>

          <div className="mt-6 grid gap-3 text-sm text-muted-ink sm:grid-cols-2">
            <p className="flex items-center gap-2">
              <Package size={16} className="text-accent" aria-hidden="true" /> Packed fresh on the
              next working day
            </p>
            <p className="flex items-center gap-2">
              <Truck size={16} className="text-accent" aria-hidden="true" /> Dispatch updates on
              Track page
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
