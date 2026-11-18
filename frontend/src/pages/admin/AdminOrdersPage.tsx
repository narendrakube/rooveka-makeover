import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import { CaretDown, Receipt } from '@phosphor-icons/react'
import { EmptyState, ErrorBanner } from '../../components/ui'
import {
  AdminPageHeader,
  AdminStat,
  FilterChips,
  LiveMessage,
  OrderStatusChip,
  SearchInput,
  StatsRow,
  TableSkeleton,
} from '../../components/admin/ui'
import { getAdminOrders, updateOrderStatus } from '../../lib/api'
import { formatINR } from '../../lib/format'
import type { Order, OrderStatus } from '../../lib/types'

const ORDER_STATUSES: OrderStatus[] = ['Pending', 'Dispatched', 'Delivered', 'Cancelled']

const STATUS_FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'Pending', label: 'Pending' },
  { value: 'Dispatched', label: 'Dispatched' },
  { value: 'Delivered', label: 'Delivered' },
  { value: 'Cancelled', label: 'Cancelled' },
]

const PAYMENT_LABEL: Record<string, string> = {
  upi: 'UPI',
  card: 'Card',
  cod: 'Cash on delivery',
}

function itemCount(order: Order): number {
  return order.items.reduce((n, item) => n + item.quantity, 0)
}

export function AdminOrdersPage() {
  const [orders, setOrders] = useState<Order[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [updatingId, setUpdatingId] = useState<string | null>(null)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [liveMessage, setLiveMessage] = useState('')

  const load = useCallback(() => {
    setLoading(true)
    setError('')
    getAdminOrders()
      .then(setOrders)
      .catch((err: unknown) =>
        setError(err instanceof Error ? err.message : 'Could not load orders.'),
      )
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return orders.filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false
      if (!q) return true
      return (
        o.orderId.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.email.toLowerCase().includes(q)
      )
    })
  }, [orders, query, statusFilter])

  const stats = useMemo(() => {
    const count = (status: OrderStatus) => orders.filter((o) => o.status === status).length
    const revenue = orders
      .filter((o) => o.status !== 'Cancelled')
      .reduce((sum, o) => sum + o.totalAmount, 0)
    return {
      pending: count('Pending'),
      dispatched: count('Dispatched'),
      delivered: count('Delivered'),
      revenue,
    }
  }, [orders])

  const hasFilters = query.trim() !== '' || statusFilter !== 'all'

  const handleStatusChange = async (order: Order, status: OrderStatus) => {
    setUpdatingId(order.orderId)
    setLiveMessage('')
    setError('')
    try {
      await updateOrderStatus(order.orderId, status)
      setOrders((prev) =>
        prev.map((o) => (o.orderId === order.orderId ? { ...o, status } : o)),
      )
      setLiveMessage(`Order ${order.orderId} updated to ${status}.`)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : `Could not update order ${order.orderId}.`,
      )
    } finally {
      setUpdatingId(null)
    }
  }

  const clearFilters = () => {
    setQuery('')
    setStatusFilter('all')
  }

  return (
    <div>
      <AdminPageHeader
        eyebrow="Fulfilment"
        title="Orders"
        description="Track every order, expand a row for items and address, and update fulfilment status. Cancelling an order restocks its items automatically."
      />

      <StatsRow>
        <AdminStat label="Pending" value={stats.pending} tone="accent" />
        <AdminStat label="Dispatched" value={stats.dispatched} />
        <AdminStat label="Delivered" value={stats.delivered} tone="success" />
        <AdminStat label="Revenue (excl. cancelled)" value={formatINR(stats.revenue)} />
      </StatsRow>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <SearchInput
          value={query}
          onChange={setQuery}
          label="Search orders"
          placeholder="Search order ID, customer, email…"
        />
        <FilterChips
          options={STATUS_FILTERS}
          value={statusFilter}
          onChange={setStatusFilter}
          label="Filter by order status"
        />
      </div>

      <div className="mt-3 min-h-5">
        <LiveMessage message={liveMessage} />
      </div>

      {error && (
        <div className="mt-3">
          <ErrorBanner message={error} onRetry={load} />
        </div>
      )}

      <div className="mt-3">
        {loading ? (
          <TableSkeleton rows={6} cols={6} />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<Receipt size={40} weight="light" />}
            title={hasFilters ? 'No matching orders' : 'No orders yet'}
            description={
              hasFilters
                ? 'Try a different order ID, customer name, or clear the filters.'
                : 'New orders from checkout will appear here in real time.'
            }
            action={
              hasFilters ? (
                <button type="button" onClick={clearFilters} className="btn-secondary !py-2.5">
                  Clear filters
                </button>
              ) : undefined
            }
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-line-soft bg-card shadow-sm">
            <table className="w-full min-w-[900px] text-sm">
              <caption className="sr-only">Order list with status controls</caption>
              <thead>
                <tr className="border-b border-line-soft bg-surface/60 text-left text-[11px] font-semibold uppercase tracking-wider text-muted-ink">
                  <th scope="col" className="px-4 py-3">Order</th>
                  <th scope="col" className="px-4 py-3">Customer</th>
                  <th scope="col" className="px-4 py-3">Items</th>
                  <th scope="col" className="px-4 py-3">Total</th>
                  <th scope="col" className="px-4 py-3">Payment</th>
                  <th scope="col" className="px-4 py-3">Status</th>
                  <th scope="col" className="px-4 py-3">Update</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((order) => {
                  const expanded = expandedId === order.orderId
                  const detailId = `order-detail-${order.orderId}`
                  return (
                    <Fragment key={order.orderId}>
                      <tr
                        className={`border-b border-line-soft/70 transition-colors hover:bg-surface/70 ${
                          expanded ? 'bg-surface/60' : ''
                        }`}
                      >
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedId(expanded ? null : order.orderId)
                            }
                            aria-expanded={expanded}
                            aria-controls={detailId}
                            className="flex cursor-pointer items-center gap-2 text-left font-mono text-sm font-semibold text-sidebar transition duration-200 hover:text-accent"
                          >
                            <CaretDown
                              size={14}
                              aria-hidden="true"
                              className={`transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`}
                            />
                            {order.orderId}
                          </button>
                          <p className="mt-0.5 pl-6 text-xs text-muted-ink">{order.createdAt}</p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-ink">{order.customerName}</p>
                          <p className="truncate text-xs text-muted-ink">{order.email}</p>
                        </td>
                        <td className="px-4 py-3 text-muted-ink">{itemCount(order)}</td>
                        <td className="whitespace-nowrap px-4 py-3 font-semibold text-ink">
                          {formatINR(order.totalAmount)}
                        </td>
                        <td className="px-4 py-3 text-muted-ink">
                          {PAYMENT_LABEL[order.paymentMethod] ?? order.paymentMethod}
                        </td>
                        <td className="px-4 py-3">
                          <OrderStatusChip status={order.status} />
                        </td>
                        <td className="px-4 py-3">
                          <select
                            className="cursor-pointer rounded-lg border border-line-soft bg-card px-2.5 py-2 text-xs font-semibold text-ink transition duration-200 hover:border-sidebar/40 focus:border-sidebar focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                            value={order.status}
                            disabled={updatingId === order.orderId}
                            onChange={(e) =>
                              void handleStatusChange(order, e.target.value as OrderStatus)
                            }
                            aria-label={`Update status for order ${order.orderId}`}
                          >
                            {ORDER_STATUSES.map((status) => (
                              <option key={status} value={status}>
                                {status}
                              </option>
                            ))}
                          </select>
                          {updatingId === order.orderId && (
                            <span className="ml-2 text-xs text-muted-ink">Saving…</span>
                          )}
                        </td>
                      </tr>
                      {expanded && (
                        <tr id={detailId} className="border-b border-line-soft/70 bg-surface/50">
                          <td colSpan={7} className="px-4 py-4">
                            <div className="grid gap-6 md:grid-cols-2">
                              <div>
                                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-ink">
                                  Items
                                </p>
                                <ul className="mt-2 space-y-2">
                                  {order.items.map((item) => (
                                    <li
                                      key={item.id}
                                      className="flex items-baseline justify-between gap-3 text-sm"
                                    >
                                      <span className="text-ink">
                                        {item.name}{' '}
                                        <span className="text-muted-ink">
                                          · {item.selectedSize}
                                        </span>
                                      </span>
                                      <span className="whitespace-nowrap text-muted-ink">
                                        {item.quantity} × {formatINR(item.price)}
                                      </span>
                                    </li>
                                  ))}
                                  {order.items.length === 0 && (
                                    <li className="text-sm text-muted-ink">No items recorded.</li>
                                  )}
                                </ul>
                                <p className="mt-3 space-y-1 text-sm text-muted-ink">
                                  <span className="block">
                                    Subtotal {formatINR(order.subtotal)} · Shipping{' '}
                                    {formatINR(order.shippingCost)}
                                  </span>
                                </p>
                              </div>
                              <div>
                                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-ink">
                                  Shipping address
                                </p>
                                <address className="mt-2 not-italic text-sm text-ink">
                                  {order.customerName}
                                  <br />
                                  {order.address}
                                  <br />
                                  {order.city}, {order.state} {order.pincode}
                                  <br />
                                  <span className="text-muted-ink">{order.phone}</span>
                                </address>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {!loading && filtered.length > 0 && (
        <p className="mt-3 text-xs text-muted-ink">
          Showing {filtered.length} of {orders.length} order{orders.length === 1 ? '' : 's'}
        </p>
      )}
    </div>
  )
}
