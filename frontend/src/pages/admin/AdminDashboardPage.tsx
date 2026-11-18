import { useCallback, useEffect, useMemo, useState } from 'react'
import { Receipt } from '@phosphor-icons/react'
import { AreaChart, CHART_COLORS, DonutChart, type ChartPoint, type DonutSlice } from '../../components/admin/charts'
import {
  AdminPageHeader,
  AdminStat,
  Pill,
  StatsRow,
} from '../../components/admin/ui'
import { getAdminOrders, getAdminProducts, getInventory } from '../../lib/api'
import { formatINR } from '../../lib/format'
import type { Order } from '../../lib/types'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** Parse "5 Nov 2026, 3:42 PM" (order createdAt format) into a Date. */
function parseCreatedAt(s: string): Date | null {
  if (!s) return null
  const m = s.match(/^(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4}),\s+(\d{1,2}):(\d{2})\s*(AM|PM)$/i)
  if (m) {
    const month = MONTHS.findIndex((mo) => mo.toLowerCase() === m[2].toLowerCase())
    if (month < 0) return null
    const hour = (parseInt(m[4], 10) % 12) + (m[6].toUpperCase() === 'PM' ? 12 : 0)
    return new Date(+m[3], month, +m[1], hour, +m[5])
  }
  const t = Date.parse(s)
  return Number.isNaN(t) ? null : new Date(t)
}

function dayKey(d: Date): string {
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
}

function shortLabel(d: Date): string {
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`
}

function pctChange(current: number, previous: number): number | null {
  if (previous === 0) return current > 0 ? null : 0
  return Math.round(((current - previous) / previous) * 100)
}

function DeltaBadge({ change, kind }: { change: number | null; kind: 'revenue' | 'orders' }) {
  if (change === null) {
    return <Pill tone="neutral">New this period</Pill>
  }
  if (change === 0) return <Pill tone="neutral">No change vs previous</Pill>
  const up = change > 0
  return (
    <Pill tone={up ? 'success' : 'danger'}>
      {up ? '↑' : '↓'} {Math.abs(change)}% vs previous {kind}
    </Pill>
  )
}

export function AdminDashboardPage() {
  const [orders, setOrders] = useState<Order[]>([])
  const [activeProducts, setActiveProducts] = useState(0)
  const [lowStock, setLowStock] = useState(0)
  const [totalStock, setTotalStock] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [days, setDays] = useState<7 | 30>(7)
  const [updated, setUpdated] = useState('')

  const load = useCallback(() => {
    setLoading(true)
    setError('')
    Promise.all([getAdminOrders(), getAdminProducts(), getInventory()])
      .then(([orderList, products, inventory]) => {
        setOrders(orderList)
        setActiveProducts(products.filter((p) => p.status === 'Active').length)
        const s = inventory.summary
        setLowStock(s.lowStock + s.outOfStock)
        setTotalStock(s.totalStock)
        setUpdated(
          new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
        )
      })
      .catch((err: unknown) =>
        setError(err instanceof Error ? err.message : 'Could not load dashboard data.'),
      )
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const analytics = useMemo(() => {
    const now = new Date()
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    const startOfTomorrow = new Date(startOfToday)
    startOfTomorrow.setDate(startOfTomorrow.getDate() + 1)
    const windowStart = new Date(startOfToday)
    windowStart.setDate(windowStart.getDate() - (days - 1))
    const prevStart = new Date(windowStart)
    prevStart.setDate(prevStart.getDate() - days)

    const parsed = orders
      .map((o) => ({ order: o, at: parseCreatedAt(o.createdAt) }))
      .filter((x): x is { order: Order; at: Date } => x.at !== null)

    const inRange = (at: Date, from: Date, to: Date) => at >= from && at < to
    // Current window is [today-(days-1), tomorrow) so orders placed today are included.
    const current = parsed.filter((x) => inRange(x.at, windowStart, startOfTomorrow))
    const previous = parsed.filter((x) => inRange(x.at, prevStart, windowStart))

    const isReal = (x: { order: Order }) => x.order.status !== 'Cancelled'
    const currentReal = current.filter(isReal)
    const previousReal = previous.filter(isReal)

    const revenueOf = (list: typeof current) =>
      list.filter(isReal).reduce((sum, x) => sum + x.order.totalAmount, 0)

    const curRevenue = revenueOf(current)
    const prevRevenue = revenueOf(previous)

    const chart: ChartPoint[] = []
    for (let i = 0; i < days; i++) {
      const d = new Date(windowStart)
      d.setDate(d.getDate() + i)
      const key = dayKey(d)
      const value = currentReal
        .filter((x) => dayKey(x.at) === key)
        .reduce((sum, x) => sum + x.order.totalAmount, 0)
      chart.push({ label: shortLabel(d), value })
    }

    const unitCounts = new Map<string, number>()
    currentReal.forEach(({ order }) => {
      order.items.forEach((item) => {
        unitCounts.set(item.name, (unitCounts.get(item.name) ?? 0) + item.quantity)
      })
    })
    const sorted = [...unitCounts.entries()].sort((a, b) => b[1] - a[1])
    const top = sorted.slice(0, 5)
    const rest = sorted.slice(5).reduce((s, [, n]) => s + n, 0)
    const slices: DonutSlice[] = top.map(([name, value], i) => ({
      label: name,
      value,
      color: CHART_COLORS[i % CHART_COLORS.length],
    }))
    if (rest > 0) {
      slices.push({ label: 'Other products', value: rest, color: CHART_COLORS[5] })
    }

    const recent = [...parsed]
      .sort((a, b) => b.at.getTime() - a.at.getTime())
      .slice(0, 5)
      .map((x) => x.order)

    return {
      curRevenue,
      curOrders: currentReal.length,
      avg: currentReal.length > 0 ? Math.round(curRevenue / currentReal.length) : 0,
      revenueDelta: pctChange(curRevenue, prevRevenue),
      ordersDelta: pctChange(currentReal.length, previousReal.length),
      chart,
      slices,
      recent,
      anyOrders: parsed.length > 0,
    }
  }, [orders, days])

  const label = days === 7 ? 'Last 7 days' : 'Last 30 days'

  return (
    <div>
      <AdminPageHeader
        eyebrow="Dashboard"
        title="Store overview"
        description={`Revenue, order flow and stock health for the ${label.toLowerCase()}. All figures come from live orders and inventory.`}
        updated={updated}
        actions={
          <label className="flex items-center gap-2 text-sm font-medium text-muted-ink">
            Period
            <select
              className="input w-auto cursor-pointer !py-2.5 text-sm font-semibold text-ink"
              value={days}
              onChange={(e) => setDays(Number(e.target.value) as 7 | 30)}
              aria-label="Analytics period"
            >
              <option value={7}>Last 7 days</option>
              <option value={30}>Last 30 days</option>
            </select>
          </label>
        }
      />

      {error && (
        <p role="alert" className="mt-4 rounded-xl border border-danger/25 bg-danger/5 px-4 py-3 text-sm font-medium text-danger">
          {error}
        </p>
      )}

      <StatsRow>
        <AdminStat
          label={`Revenue (${label.toLowerCase()})`}
          value={loading ? '—' : formatINR(analytics.curRevenue)}
          tone="accent"
          badge={loading ? undefined : <DeltaBadge change={analytics.revenueDelta} kind="revenue" />}
        />
        <AdminStat
          label="Orders"
          value={loading ? '—' : analytics.curOrders}
          badge={loading ? undefined : <DeltaBadge change={analytics.ordersDelta} kind="orders" />}
        />
        <AdminStat
          label="Average order value"
          value={loading ? '—' : formatINR(analytics.avg)}
        />
        <AdminStat
          label="Stock needing attention"
          value={loading ? '—' : lowStock}
          tone={lowStock > 0 ? 'amber' : 'success'}
          badge={
            loading ? undefined : lowStock > 0 ? (
              <Pill tone="amber">Low or out of stock</Pill>
            ) : (
              <Pill tone="success">All products in stock</Pill>
            )
          }
        />
      </StatsRow>

      <div className="mt-6 grid gap-4 xl:grid-cols-3">
        <section className="rounded-xl border border-line-soft bg-card p-4 shadow-sm sm:p-5 xl:col-span-2">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-ink">Revenue trend</h2>
              <p className="text-xs text-muted-ink">
                Daily non-cancelled order totals · {label}
              </p>
            </div>
            <Pill tone="neutral">{activeProducts} active products</Pill>
          </div>
          {loading ? (
            <div className="h-52 animate-pulse rounded-lg bg-muted/60" aria-hidden="true" />
          ) : (
            <AreaChart data={analytics.chart} ariaLabel={`Daily revenue, ${label}`} />
          )}
        </section>

        <section className="rounded-xl border border-line-soft bg-card p-4 shadow-sm sm:p-5">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-ink">Units sold by product</h2>
            <p className="text-xs text-muted-ink">Non-cancelled orders · {label}</p>
          </div>
          {loading ? (
            <div className="h-52 animate-pulse rounded-lg bg-muted/60" aria-hidden="true" />
          ) : analytics.slices.length > 0 ? (
            <DonutChart
              data={analytics.slices}
              ariaLabel={`Units sold by product, ${label}`}
              centerLabel="units sold"
              centerValue={String(analytics.slices.reduce((s, x) => s + x.value, 0))}
            />
          ) : (
            <p className="flex h-40 items-center justify-center text-sm text-muted-ink">
              No sales in this period.
            </p>
          )}
        </section>
      </div>

      <section className="mt-4 rounded-xl border border-line-soft bg-card p-4 shadow-sm sm:p-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-ink">Recent orders</h2>
            <p className="text-xs text-muted-ink">
              {totalStock.toLocaleString('en-IN')} units on hand across the catalog
            </p>
          </div>
          <a
            href="/admin/orders"
            className="cursor-pointer text-sm font-semibold text-accent transition duration-200 hover:text-ink"
          >
            View all orders →
          </a>
        </div>
        {loading ? (
          <div className="space-y-2" aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-10 animate-pulse rounded-lg bg-muted/60" />
            ))}
          </div>
        ) : analytics.recent.length === 0 ? (
          <p className="flex items-center gap-2 py-6 text-sm text-muted-ink">
            <Receipt size={20} aria-hidden="true" />
            {analytics.anyOrders
              ? 'No orders inside this period yet.'
              : 'No orders yet — new checkouts will appear here.'}
          </p>
        ) : (
          <ul className="divide-y divide-line-soft">
            {analytics.recent.map((o) => (
              <li key={o.orderId} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink">
                    {o.customerName}{' '}
                    <span className="font-normal text-muted-ink">· {o.orderId}</span>
                  </p>
                  <p className="text-xs text-muted-ink">{o.createdAt}</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm font-semibold text-ink">{formatINR(o.totalAmount)}</span>
                  <span
                    className={`chip ${
                      o.status === 'Delivered'
                        ? 'bg-success/10 text-success'
                        : o.status === 'Cancelled'
                          ? 'bg-danger/10 text-danger'
                          : o.status === 'Pending'
                            ? 'bg-accent-soft text-accent'
                            : 'bg-sidebar/10 text-sidebar'
                    }`}
                  >
                    {o.status}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
