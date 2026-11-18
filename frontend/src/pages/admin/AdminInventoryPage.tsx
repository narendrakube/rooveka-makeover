import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowsClockwise, Stack } from '@phosphor-icons/react'
import { ProductMedia } from '../../components/ProductMedia'
import { EmptyState, ErrorBanner } from '../../components/ui'
import {
  AdminPageHeader,
  AdminStat,
  FilterChips,
  LiveMessage,
  SearchInput,
  StockStateChip,
  StatsRow,
  TableSkeleton,
} from '../../components/admin/ui'
import { getInventory, setInventoryStock } from '../../lib/api'
import type { InventoryItem, InventoryResponse, StockState } from '../../lib/types'

const STATE_FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'in', label: 'In stock' },
  { value: 'low', label: 'Low stock' },
  { value: 'out', label: 'Out of stock' },
]

function stateFor(qty: number, threshold: number): StockState {
  if (qty <= 0) return 'out'
  if (qty <= threshold) return 'low'
  return 'in'
}

function stockCellClass(state: StockState): string {
  if (state === 'out') return 'text-danger'
  if (state === 'low') return 'text-amber'
  return 'text-ink'
}

export function AdminInventoryPage() {
  const [data, setData] = useState<InventoryResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [stateFilter, setStateFilter] = useState('all')
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [savingKey, setSavingKey] = useState<string | null>(null)
  const [liveMessage, setLiveMessage] = useState('')
  const [updated, setUpdated] = useState('')

  const load = useCallback(() => {
    setLoading(true)
    setError('')
    getInventory()
      .then((res) => {
        setData(res)
        setDrafts({})
        setUpdated(
          new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
        )
      })
      .catch((err: unknown) =>
        setError(err instanceof Error ? err.message : 'Could not load inventory.'),
      )
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const items = data?.items ?? []
  const summary = data?.summary

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return items.filter((item) => {
      if (stateFilter !== 'all' && item.stockState !== stateFilter) return false
      if (!q) return true
      return (
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.itemId.toLowerCase().includes(q)
      )
    })
  }, [items, query, stateFilter])

  const hasFilters = query.trim() !== '' || stateFilter !== 'all'

  const keyOf = (item: InventoryItem) => `${item.itemType}:${item.itemId}`

  const handleSave = async (item: InventoryItem) => {
    const key = keyOf(item)
    const raw = (drafts[key] ?? String(item.stockQty)).trim()
    const qty = Number(raw)
    if (!Number.isInteger(qty) || qty < 0) {
      setError('Stock must be a whole number of 0 or more.')
      return
    }
    setSavingKey(key)
    setError('')
    setLiveMessage('')
    try {
      const res = await setInventoryStock(item.itemId, item.itemType, qty)
      const newQty = res.item.stockQty
      const threshold = res.item.lowStockThreshold ?? item.lowStockThreshold
      setData((prev) =>
        prev
          ? {
              ...prev,
              items: prev.items.map((it) =>
                it.itemType === item.itemType && it.itemId === item.itemId
                  ? {
                      ...it,
                      stockQty: newQty,
                      remaining: newQty,
                      lowStockThreshold: threshold,
                      stockState: stateFor(newQty, threshold),
                    }
                  : it,
              ),
              summary: recalcSummary(prev, item, newQty, threshold),
            }
          : prev,
      )
      setDrafts((prev) => {
        const next = { ...prev }
        delete next[key]
        return next
      })
      setLiveMessage(`${item.name} stock set to ${newQty}.`)
      setUpdated(
        new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : `Could not update ${item.name}.`)
    } finally {
      setSavingKey(null)
    }
  }

  const clearFilters = () => {
    setQuery('')
    setStateFilter('all')
  }

  return (
    <div>
      <AdminPageHeader
        eyebrow="Stock"
        title="Inventory"
        description="Live stock across products and gift piles, with sold and delivered counts from orders. Adjust a quantity and save — the storefront updates immediately."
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
          label="Units on hand"
          value={loading || !summary ? '—' : summary.totalStock.toLocaleString('en-IN')}
        />
        <AdminStat
          label="Sold (all time)"
          value={loading || !summary ? '—' : summary.totalSold.toLocaleString('en-IN')}
          tone="accent"
        />
        <AdminStat
          label="Delivered"
          value={loading || !summary ? '—' : summary.totalDelivered.toLocaleString('en-IN')}
          tone="success"
        />
        <AdminStat
          label="Needs attention"
          value={loading || !summary ? '—' : summary.lowStock + summary.outOfStock}
          tone={summary && summary.lowStock + summary.outOfStock > 0 ? 'amber' : 'success'}
          badge={
            !loading && summary ? (
              summary.lowStock + summary.outOfStock > 0 ? (
                <span className="inline-flex items-center rounded-full bg-amber-soft px-2.5 py-1 text-xs font-semibold text-amber">
                  {summary.lowStock} low · {summary.outOfStock} out
                </span>
              ) : (
                <span className="inline-flex items-center rounded-full bg-success/10 px-2.5 py-1 text-xs font-semibold text-success">
                  All stocked
                </span>
              )
            ) : undefined
          }
        />
      </StatsRow>

      {!loading && summary && summary.alerts.length > 0 && (
        <div
          role="status"
          className="mt-4 rounded-xl border border-amber/30 bg-amber-soft/70 px-4 py-3 text-sm text-amber"
        >
          <span className="font-semibold">Needs restock: </span>
          {summary.alerts.map((a) => a.name).join(' · ')}
        </div>
      )}

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <SearchInput
          value={query}
          onChange={setQuery}
          label="Search inventory"
          placeholder="Search product, category, id…"
        />
        <FilterChips
          options={STATE_FILTERS}
          value={stateFilter}
          onChange={setStateFilter}
          label="Filter by stock state"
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
          <TableSkeleton rows={6} cols={7} />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<Stack size={40} weight="light" />}
            title={hasFilters ? 'No matching inventory' : 'No inventory yet'}
            description={
              hasFilters
                ? 'Try a different search term or clear the filters.'
                : 'Inventory rows are created automatically when products are added.'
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
            <table className="w-full min-w-[940px] text-sm">
              <caption className="sr-only">
                Inventory with sold, delivered and editable stock quantities
              </caption>
              <thead>
                <tr className="border-b border-line-soft bg-surface/60 text-left text-[11px] font-semibold uppercase tracking-wider text-muted-ink">
                  <th scope="col" className="px-4 py-3">Item</th>
                  <th scope="col" className="px-4 py-3">State</th>
                  <th scope="col" className="px-4 py-3 text-right">Sold</th>
                  <th scope="col" className="px-4 py-3 text-right">Delivered</th>
                  <th scope="col" className="px-4 py-3 text-right">Remaining</th>
                  <th scope="col" className="px-4 py-3 text-right">Low at</th>
                  <th scope="col" className="px-4 py-3">Stock qty</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item) => {
                  const key = keyOf(item)
                  const draft = drafts[key] ?? String(item.stockQty)
                  const dirty = draft !== String(item.stockQty)
                  const saving = savingKey === key
                  const state = item.stockState
                  return (
                    <tr
                      key={key}
                      className="border-b border-line-soft/70 transition-colors last:border-b-0 hover:bg-surface/70"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="h-11 w-11 shrink-0 overflow-hidden rounded-lg">
                            <ProductMedia
                              images={[]}
                              name={item.name}
                              imageTag={item.imageTag}
                              className="h-11 w-11"
                            />
                          </div>
                          <div className="min-w-0">
                            <p className="flex items-center gap-2 font-semibold text-ink">
                              <span className="truncate">{item.name}</span>
                              {item.itemType === 'gift' && (
                                <span className="chip bg-accent-soft text-accent">Gift</span>
                              )}
                            </p>
                            <p className="truncate text-xs text-muted-ink">
                              {item.category}
                              {item.status === 'Inactive' && ' · Inactive'}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <StockStateChip state={state} />
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-muted-ink">
                        {item.sold.toLocaleString('en-IN')}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-muted-ink">
                        {item.delivered.toLocaleString('en-IN')}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-semibold tabular-nums ${stockCellClass(state)}`}
                      >
                        {item.remaining.toLocaleString('en-IN')}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-muted-ink">
                        {item.lowStockThreshold}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <label className="sr-only" htmlFor={`stock-${key}`}>
                            Stock quantity for {item.name}
                          </label>
                          <input
                            id={`stock-${key}`}
                            type="number"
                            min="0"
                            step="1"
                            className={`input w-24 !py-2 text-sm tabular-nums ${
                              dirty ? 'border-accent' : ''
                            }`}
                            value={draft}
                            onChange={(e) =>
                              setDrafts((prev) => ({ ...prev, [key]: e.target.value }))
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && dirty && !saving) void handleSave(item)
                            }}
                          />
                          <button
                            type="button"
                            onClick={() => void handleSave(item)}
                            disabled={!dirty || saving}
                            className="btn-secondary !px-3 !py-2 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-40"
                            aria-label={`Save stock for ${item.name}`}
                          >
                            {saving ? 'Saving…' : 'Save'}
                          </button>
                          {dirty && !saving && (
                            <button
                              type="button"
                              onClick={() =>
                                setDrafts((prev) => {
                                  const next = { ...prev }
                                  delete next[key]
                                  return next
                                })
                              }
                              className="cursor-pointer text-xs font-semibold text-muted-ink transition duration-200 hover:text-ink"
                            >
                              Reset
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {!loading && filtered.length > 0 && (
        <p className="mt-3 text-xs text-muted-ink">
          Showing {filtered.length} of {items.length} item{items.length === 1 ? '' : 's'}
          {summary && ` · ${summary.totalStock.toLocaleString('en-IN')} units on hand`}
        </p>
      )}
    </div>
  )
}

/** Recompute dashboard-style summary after an in-place stock edit. */
function recalcSummary(
  prev: InventoryResponse,
  edited: InventoryItem,
  newQty: number,
  threshold: number,
): InventoryResponse['summary'] {
  const newState = stateFor(newQty, threshold)
  const s = prev.summary

  const alerts = s.alerts.filter(
    (a) => !(a.itemType === edited.itemType && a.itemId === edited.itemId),
  )
  if (newState !== 'in' && edited.status !== 'Inactive') {
    alerts.push({ ...edited, stockQty: newQty, remaining: newQty, stockState: newState })
  }

  const countFor = (state: StockState) =>
    prev.items.filter((it) => {
      if (it.itemType === edited.itemType && it.itemId === edited.itemId) {
        return newState === state
      }
      return it.stockState === state
    }).length

  return {
    ...s,
    totalStock: s.totalStock - edited.stockQty + newQty,
    inStock: countFor('in'),
    lowStock: countFor('low'),
    outOfStock: countFor('out'),
    alerts,
    // sold/delivered are order-derived and unchanged by manual edits
  }
}
