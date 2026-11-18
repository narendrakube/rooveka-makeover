import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowsClockwise, CaretDown, Users } from '@phosphor-icons/react'
import { EmptyState, ErrorBanner } from '../../components/ui'
import {
  AdminPageHeader,
  AdminStat,
  FilterChips,
  LiveMessage,
  OrderStatusChip,
  Pagination,
  SearchInput,
  StatsRow,
  TableSkeleton,
} from '../../components/admin/ui'
import { formatINR } from '../../lib/format'
import { getAdminCustomers, getAdminOrders, setCustomerStatus } from '../../lib/api'
import type { AdminCustomer, CustomersResponse, Order } from '../../lib/types'

const PAGE_SIZE = 12

const STATUS_FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'disabled', label: 'Blocked' },
  { value: 'guest', label: 'Guest checkouts' },
]

const SORT_OPTIONS = [
  { value: 'recent', label: 'Recent activity' },
  { value: 'name', label: 'Name A–Z' },
  { value: 'spent', label: 'Highest spend' },
  { value: 'orders', label: 'Most orders' },
]

const CUSTOMER_STATUS_CHIP: Record<string, string> = {
  active: 'bg-success/10 text-success',
  disabled: 'bg-danger/10 text-danger',
  guest: 'bg-accent-soft text-accent',
}

const CUSTOMER_STATUS_LABEL: Record<string, string> = {
  active: 'Active',
  disabled: 'Blocked',
  guest: 'Guest',
}

function CustomerStatusChip({ status }: { status: string }) {
  return (
    <span className={`chip whitespace-nowrap ${CUSTOMER_STATUS_CHIP[status] ?? 'bg-muted text-muted-ink'}`}>
      {CUSTOMER_STATUS_LABEL[status] ?? status}
    </span>
  )
}

function itemCount(order: Order): number {
  return order.items.reduce((n, item) => n + item.quantity, 0)
}

export function AdminCustomersPage() {
  const [data, setData] = useState<CustomersResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [sort, setSort] = useState('recent')
  const [page, setPage] = useState(1)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [orders, setOrders] = useState<Order[] | null>(null)
  const [ordersError, setOrdersError] = useState('')
  const [busyId, setBusyId] = useState<number | null>(null)
  const [liveMessage, setLiveMessage] = useState('')
  const [updated, setUpdated] = useState('')

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(query.trim())
      setPage(1)
    }, 350)
    return () => window.clearTimeout(timer)
  }, [query])

  const load = useCallback(() => {
    setLoading(true)
    setError('')
    getAdminCustomers({ page, limit: PAGE_SIZE, search, status: statusFilter, sort })
      .then((res) => {
        setData(res)
        setUpdated(new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }))
      })
      .catch((err: unknown) =>
        setError(err instanceof Error ? err.message : 'Could not load customers.'),
      )
      .finally(() => setLoading(false))
  }, [page, search, statusFilter, sort])

  useEffect(() => {
    load()
  }, [load])

  const customers = data?.customers ?? []
  const summary = data?.summary
  const total = data?.total ?? 0
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const hasFilters = query.trim() !== '' || statusFilter !== 'all' || sort !== 'recent'

  const rowKey = (customer: AdminCustomer) =>
    customer.kind === 'guest' ? `guest:${customer.email}` : `account:${customer.id}`

  const loadOrders = useCallback(() => {
    if (orders) return
    setOrdersError('')
    getAdminOrders()
      .then(setOrders)
      .catch((err: unknown) =>
        setOrdersError(err instanceof Error ? err.message : 'Could not load order history.'),
      )
  }, [orders])

  const ordersByEmail = useMemo(() => {
    const byEmail = new Map<string, Order[]>()
    if (!orders) return byEmail
    for (const order of orders) {
      const key = order.email.trim().toLowerCase()
      const list = byEmail.get(key)
      if (list) list.push(order)
      else byEmail.set(key, [order])
    }
    return byEmail
  }, [orders])

  const historyFor = (email: string) =>
    ordersByEmail.get(email.trim().toLowerCase()) ?? []

  const handleStatusToggle = async (customer: AdminCustomer) => {
    if (customer.id === null) return
    const next = customer.status !== 'active'
    setBusyId(customer.id)
    setLiveMessage('')
    setError('')
    try {
      const res = await setCustomerStatus(customer.id, next)
      setData((prev) =>
        prev
          ? {
              ...prev,
              customers: prev.customers.map((c) =>
                c.id === customer.id
                  ? { ...c, isActive: next, status: next ? ('active' as const) : ('disabled' as const) }
                  : c,
              ),
              summary: {
                ...prev.summary,
                active: prev.summary.active + (next ? 1 : -1),
                disabled: prev.summary.disabled + (next ? -1 : 1),
              },
            }
          : prev,
      )
      setLiveMessage(res.message)
    } catch (err) {
      setError(err instanceof Error ? err.message : `Could not update ${customer.name}.`)
    } finally {
      setBusyId(null)
    }
  }

  const clearFilters = () => {
    setQuery('')
    setStatusFilter('all')
    setSort('recent')
    setPage(1)
  }

  return (
    <div>
      <AdminPageHeader
        eyebrow="Customers"
        title="Customers"
        description="Every registered account and guest checkout in one list — contact details, order history, lifetime spend and sign-in status. Block a customer to stop them signing in; guest rows can only place orders as a guest."
        updated={updated}
        actions={
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="btn-secondary !py-2.5 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <ArrowsClockwise size={15} className="inline" aria-hidden="true" /> Refresh
          </button>
        }
      />

      <StatsRow>
        <AdminStat
          label="Customers"
          value={loading || !summary ? '—' : summary.total.toLocaleString('en-IN')}
          badge={
            !loading && summary && summary.withOrders > 0 ? (
              <span className="inline-flex items-center rounded-full bg-sidebar/10 px-2.5 py-1 text-xs font-semibold text-sidebar">
                {summary.withOrders.toLocaleString('en-IN')} have ordered
              </span>
            ) : undefined
          }
        />
        <AdminStat
          label="Active accounts"
          value={loading || !summary ? '—' : summary.active.toLocaleString('en-IN')}
          tone="success"
          badge={
            !loading && summary && summary.disabled > 0 ? (
              <span className="inline-flex items-center rounded-full bg-danger/10 px-2.5 py-1 text-xs font-semibold text-danger">
                {summary.disabled} blocked
              </span>
            ) : undefined
          }
        />
        <AdminStat
          label="Guest checkouts"
          value={loading || !summary ? '—' : summary.guests.toLocaleString('en-IN')}
          tone="accent"
        />
        <AdminStat
          label="Lifetime value"
          value={loading || !summary ? '—' : formatINR(summary.revenue)}
          badge={
            <span className="inline-flex items-center rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-muted-ink">
              excl. cancelled orders
            </span>
          }
        />
      </StatsRow>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <SearchInput
          value={query}
          onChange={setQuery}
          label="Search customers"
          placeholder="Search name, email, phone…"
        />
        <FilterChips
          options={STATUS_FILTERS}
          value={statusFilter}
          onChange={setStatusFilter}
          label="Filter by customer status"
        />
        <label className="flex items-center gap-2">
          <span className="sr-only">Sort customers</span>
          <select
            className="cursor-pointer rounded-lg border border-line-soft bg-card px-3 py-2.5 text-sm font-medium text-ink transition duration-200 hover:border-sidebar/40 focus:border-sidebar focus:outline-none"
            value={sort}
            onChange={(e) => {
              setSort(e.target.value)
              setPage(1)
            }}
            aria-label="Sort customers"
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>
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
          <TableSkeleton rows={6} cols={7} />
        ) : customers.length === 0 ? (
          <EmptyState
            icon={<Users size={40} weight="light" />}
            title={hasFilters ? 'No matching customers' : 'No customers yet'}
            description={
              hasFilters
                ? 'Try a different name, email or phone number, or clear the filters.'
                : 'Registered accounts and guest checkouts appear here as soon as they shop.'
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
            <table className="w-full min-w-[1040px] text-sm">
              <caption className="sr-only">
                Customer list with contact details, order totals and account status
              </caption>
              <thead>
                <tr className="border-b border-line-soft bg-surface/60 text-left text-[11px] font-semibold uppercase tracking-wider text-muted-ink">
                  <th scope="col" className="px-4 py-3">Customer</th>
                  <th scope="col" className="px-4 py-3">Contact</th>
                  <th scope="col" className="px-4 py-3">Orders</th>
                  <th scope="col" className="px-4 py-3">Total spent</th>
                  <th scope="col" className="px-4 py-3">Last order</th>
                  <th scope="col" className="px-4 py-3">Rewards</th>
                  <th scope="col" className="px-4 py-3">Status</th>
                  <th scope="col" className="px-4 py-3">Action</th>
                </tr>
              </thead>
              <tbody>
                {customers.map((customer) => {
                  const key = rowKey(customer)
                  const expanded = expandedId === key
                  const detailId = `customer-detail-${key.replace(/[^a-zA-Z0-9:-]/g, '')}`
                  const history = expanded ? historyFor(customer.email) : []
                  return (
                    <CustomerRow
                      key={key}
                      customer={customer}
                      expanded={expanded}
                      detailId={detailId}
                      history={history}
                      ordersLoaded={orders !== null}
                      ordersError={ordersError}
                      busy={busyId === customer.id}
                      onToggle={() => {
                        setExpandedId(expanded ? null : key)
                        if (!expanded) loadOrders()
                      }}
                      onStatusToggle={() => void handleStatusToggle(customer)}
                    />
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {!loading && customers.length > 0 && (
        <Pagination
          page={page}
          totalPages={totalPages}
          total={total}
          pageSize={PAGE_SIZE}
          onChange={setPage}
        />
      )}
    </div>
  )
}

function CustomerRow({
  customer,
  expanded,
  detailId,
  history,
  ordersLoaded,
  ordersError,
  busy,
  onToggle,
  onStatusToggle,
}: {
  customer: AdminCustomer
  expanded: boolean
  detailId: string
  history: Order[]
  ordersLoaded: boolean
  ordersError: string
  busy: boolean
  onToggle: () => void
  onStatusToggle: () => void
}) {
  return (
    <>
      <tr
        className={`border-b border-line-soft/70 transition-colors hover:bg-surface/70 ${
          expanded ? 'bg-surface/60' : ''
        }`}
      >
        <td className="px-4 py-3">
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={expanded}
            aria-controls={detailId}
            className="flex cursor-pointer items-center gap-2 text-left transition duration-200 hover:text-accent"
          >
            <CaretDown
              size={14}
              aria-hidden="true"
              className={`shrink-0 text-muted-ink transition-transform duration-200 ${
                expanded ? 'rotate-180' : ''
              }`}
            />
            <span className="min-w-0">
              <span className="flex items-center gap-2 font-semibold text-ink">
                <span className="truncate">{customer.name}</span>
                {customer.kind === 'guest' && (
                  <span className="chip bg-accent-soft text-accent">Guest</span>
                )}
              </span>
              <span className="block truncate text-xs text-muted-ink">{customer.email}</span>
            </span>
          </button>
        </td>
        <td className="px-4 py-3">
          <p className="text-ink">{customer.phone || '—'}</p>
          <p className="text-xs text-muted-ink">
            {customer.kind === 'account'
              ? `Joined ${customer.joinedAt}`
              : `First order ${customer.joinedAt}`}
          </p>
        </td>
        <td className="px-4 py-3">
          <span className="tabular-nums text-ink">{customer.orderCount}</span>
          {customer.orderCount > 0 && (
            <span className="block text-xs text-muted-ink">expand row for history</span>
          )}
        </td>
        <td className="whitespace-nowrap px-4 py-3 font-semibold tabular-nums text-ink">
          {formatINR(customer.totalSpent)}
        </td>
        <td className="whitespace-nowrap px-4 py-3 text-muted-ink">{customer.lastOrderAt || '—'}</td>
        <td className="px-4 py-3 tabular-nums text-muted-ink">{customer.rewardCount}</td>
        <td className="px-4 py-3">
          <CustomerStatusChip status={customer.status} />
        </td>
        <td className="px-4 py-3">
          {customer.kind === 'account' ? (
            <button
              type="button"
              onClick={onStatusToggle}
              disabled={busy}
              aria-label={
                customer.status === 'active'
                  ? `Block ${customer.name}`
                  : `Unblock ${customer.name}`
              }
              className="btn-secondary !px-3 !py-2 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy ? 'Saving…' : customer.status === 'active' ? 'Block' : 'Unblock'}
            </button>
          ) : (
            <span className="text-xs text-muted-ink">No account</span>
          )}
        </td>
      </tr>
      {expanded && (
        <tr id={detailId} className="border-b border-line-soft/70 bg-surface/50">
          <td colSpan={8} className="px-4 py-4">
            <div className="grid gap-6 md:grid-cols-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-ink">
                  Account
                </p>
                <ul className="mt-2 space-y-1 text-sm text-ink">
                  <li>
                    <span className="text-muted-ink">Email: </span>
                    {customer.email}
                  </li>
                  <li>
                    <span className="text-muted-ink">Phone: </span>
                    {customer.phone || '—'}
                  </li>
                  <li>
                    <span className="text-muted-ink">
                      {customer.kind === 'account' ? 'Joined: ' : 'First order: '}
                    </span>
                    {customer.joinedAt}
                  </li>
                  {customer.kind === 'account' && (
                    <li>
                      <span className="text-muted-ink">Last sign-in: </span>
                      {customer.lastLoginAt || 'Never'}
                    </li>
                  )}
                  <li>
                    <span className="text-muted-ink">Rewards earned: </span>
                    {customer.rewardCount}
                  </li>
                </ul>
              </div>
              <div className="md:col-span-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-ink">
                  Order history ({customer.orderCount})
                </p>
                {ordersError ? (
                  <p className="mt-2 text-sm text-danger">{ordersError}</p>
                ) : !ordersLoaded ? (
                  <p className="mt-2 text-sm text-muted-ink">Loading order history…</p>
                ) : history.length === 0 ? (
                  <p className="mt-2 text-sm text-muted-ink">
                    No orders placed with this email yet.
                  </p>
                ) : (
                  <ul className="mt-2 space-y-2">
                    {history.map((order) => (
                      <li
                        key={order.orderId}
                        className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-lg border border-line-soft bg-card px-3 py-2 text-sm"
                      >
                        <span className="font-mono text-sm font-semibold text-sidebar">
                          {order.orderId}
                        </span>
                        <span className="text-muted-ink">{order.createdAt}</span>
                        <span className="text-muted-ink">
                          {itemCount(order)} item{itemCount(order) === 1 ? '' : 's'}
                        </span>
                        <span className="font-semibold tabular-nums text-ink">
                          {formatINR(order.totalAmount)}
                        </span>
                        <OrderStatusChip status={order.status} />
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  )
}
