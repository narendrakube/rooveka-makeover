import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowsClockwise, Tag } from '@phosphor-icons/react'
import { EmptyState, ErrorBanner } from '../../components/ui'
import {
  AdminPageHeader,
  AdminStat,
  FilterChips,
  LiveMessage,
  Pill,
  ProductStatusChip,
  SearchInput,
  StatsRow,
  TableSkeleton,
} from '../../components/admin/ui'
import { ApiError, bulkUpdatePrices, getPrices, setSizePrice } from '../../lib/api'
import { formatINR } from '../../lib/format'
import type { PriceHistoryEntry, PriceProduct, PricesResponse } from '../../lib/types'

const CATEGORY_FILTERS = [
  { value: 'all', label: 'All products' },
  { value: 'Active', label: 'Active' },
  { value: 'Inactive', label: 'Inactive' },
]

const SOURCE_LABEL: Record<string, string> = {
  manual: 'Manual edit',
  sizes: 'Variant edit',
  bulk: 'Bulk update',
}

function formatStamp(s: string): string {
  if (!s) return '—'
  const d = new Date(s.replace(' ', 'T'))
  if (Number.isNaN(d.getTime())) return s
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function isToday(s: string): boolean {
  const d = new Date(s.replace(' ', 'T'))
  if (Number.isNaN(d.getTime())) return false
  const now = new Date()
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  )
}

const priceKey = (productId: string, label: string) => `${productId}::${label}`

export function AdminPricesPage() {
  const [products, setProducts] = useState<PriceProduct[]>([])
  const [history, setHistory] = useState<PriceHistoryEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [savingKey, setSavingKey] = useState<string | null>(null)
  const [liveMessage, setLiveMessage] = useState('')
  const [updated, setUpdated] = useState('')

  // Bulk bar
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [bulkMode, setBulkMode] = useState<'percent' | 'absolute'>('percent')
  const [bulkValue, setBulkValue] = useState('')
  const [bulkBusy, setBulkBusy] = useState(false)

  const load = useCallback(() => {
    setLoading(true)
    setError('')
    getPrices()
      .then((res: PricesResponse) => {
        setProducts(res.products)
        setHistory(res.history)
        setDrafts({})
        setUpdated(
          new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
        )
      })
      .catch((err: unknown) =>
        setError(err instanceof Error ? err.message : 'Could not load prices.'),
      )
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return products.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false
      if (!q) return true
      return (
        p.name.toLowerCase().includes(q) ||
        (p.category ?? '').toLowerCase().includes(q)
      )
    })
  }, [products, query, statusFilter])

  const visibleIds = filtered.map((p) => p.id)
  const allVisibleSelected = visibleIds.length > 0 && visibleIds.every((id) => selected.has(id))

  const stats = useMemo(() => {
    const variants = products.reduce((n, p) => n + p.sizes.length, 0)
    const todayChanges = history.filter((h) => isToday(h.createdAt)).length
    return { products: products.length, variants, todayChanges }
  }, [products, history])

  const scopeProducts = useMemo(
    () => (selected.size > 0 ? products.filter((p) => selected.has(p.id)) : products),
    [products, selected],
  )
  const scopeVariants = scopeProducts.reduce((n, p) => n + p.sizes.length, 0)

  const bulkPreview = useMemo(() => {
    const value = Number(bulkValue)
    if (!Number.isFinite(value) || value <= 0 || scopeVariants === 0) return null
    if (bulkMode === 'percent' && value > 100) return null
    const first = scopeProducts[0]?.sizes[0]
    if (!first) return null
    const next =
      bulkMode === 'percent'
        ? Math.round(first.price * (1 + value / 100) * 100) / 100
        : Math.round((first.price + value) * 100) / 100
    if (next <= 0) return null
    return { from: first.price, to: next }
  }, [bulkMode, bulkValue, scopeProducts, scopeVariants])

  const keyOf = (productId: string, label: string) => priceKey(productId, label)

  const handleSavePrice = async (product: PriceProduct, label: string) => {
    const key = keyOf(product.id, label)
    const raw = (drafts[key] ?? '').trim()
    if (raw === '') return
    const price = Number(raw)
    if (!Number.isFinite(price) || price <= 0) {
      setError('Price must be a number greater than 0.')
      return
    }
    setSavingKey(key)
    setError('')
    setLiveMessage('')
    try {
      await setSizePrice(product.id, label, price)
      setLiveMessage(`${product.name} · ${label} updated to ${formatINR(price)}.`)
      load()
    } catch (err) {
      setError(
        err instanceof Error ? err.message : `Could not update ${product.name} price.`,
      )
    } finally {
      setSavingKey(null)
    }
  }

  const toggleSelected = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const toggleAllVisible = () => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (allVisibleSelected) visibleIds.forEach((id) => next.delete(id))
      else visibleIds.forEach((id) => next.add(id))
      return next
    })
  }

  const applyBulk = async () => {
    const value = Number(bulkValue)
    if (!Number.isFinite(value) || value <= 0) {
      setError('Enter a value greater than 0.')
      return
    }
    if (bulkMode === 'percent' && value > 100) {
      setError('Percentage must be 100 or less.')
      return
    }
    if (scopeVariants === 0) {
      setError('No products in scope.')
      return
    }
    setBulkBusy(true)
    setError('')
    setLiveMessage('')
    try {
      const res = await bulkUpdatePrices({
        mode: bulkMode,
        value,
        ...(selected.size > 0 ? { productIds: [...selected] } : {}),
      })
      setLiveMessage(res.message)
      setSelected(new Set())
      setBulkValue('')
      load()
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setLiveMessage(err.message)
      } else {
        setError(err instanceof Error ? err.message : 'Bulk update failed.')
      }
    } finally {
      setBulkBusy(false)
    }
  }

  const clearFilters = () => {
    setQuery('')
    setStatusFilter('all')
  }

  const hasFilters = query.trim() !== '' || statusFilter !== 'all'
  const bulkInvalid =
    bulkValue.trim() === '' ||
    !Number.isFinite(Number(bulkValue)) ||
    Number(bulkValue) <= 0 ||
    (bulkMode === 'percent' && Number(bulkValue) > 100)

  return (
    <div>
      <AdminPageHeader
        eyebrow="Pricing"
        title="Live price center"
        description="Edit variant prices inline, apply bulk adjustments, and audit every change. Checkout always charges the latest price."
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
        <AdminStat label="Products tracked" value={loading ? '—' : stats.products} />
        <AdminStat
          label="Price variants"
          value={loading ? '—' : stats.variants}
          tone="accent"
        />
        <AdminStat
          label="Changes today"
          value={loading ? '—' : stats.todayChanges}
          tone={stats.todayChanges > 0 ? 'success' : 'default'}
        />
        <AdminStat
          label="Latest change"
          value={history[0] ? formatINR(history[0].newPrice) : loading ? '—' : '—'}
          badge={
            history[0] ? (
              <Pill tone="neutral">
                {history[0].productName} · {history[0].sizeLabel}
              </Pill>
            ) : undefined
          }
        />
      </StatsRow>

      {/* ── Bulk adjust bar ─────────────────────────────────────────────── */}
      <section
        aria-label="Bulk price adjustment"
        className="mt-6 rounded-xl border border-sidebar/20 bg-sidebar/5 p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-end gap-4">
          <div>
            <p className="text-sm font-semibold text-ink">Bulk adjust</p>
            <p className="text-xs text-muted-ink">
              {selected.size > 0
                ? `${selected.size} product${selected.size === 1 ? '' : 's'} selected · ${scopeVariants} variants`
                : `All products · ${scopeVariants} variants`}
            </p>
          </div>

          <div className="flex overflow-hidden rounded-lg border border-line-soft bg-card" role="group" aria-label="Adjustment type">
            <button
              type="button"
              onClick={() => setBulkMode('percent')}
              aria-pressed={bulkMode === 'percent'}
              className={`cursor-pointer px-3.5 py-2 text-xs font-semibold transition duration-200 ${
                bulkMode === 'percent'
                  ? 'bg-sidebar text-white'
                  : 'text-muted-ink hover:text-ink'
              }`}
            >
              Percent %
            </button>
            <button
              type="button"
              onClick={() => setBulkMode('absolute')}
              aria-pressed={bulkMode === 'absolute'}
              className={`cursor-pointer px-3.5 py-2 text-xs font-semibold transition duration-200 ${
                bulkMode === 'absolute'
                  ? 'bg-sidebar text-white'
                  : 'text-muted-ink hover:text-ink'
              }`}
            >
              Flat ₹
            </button>
          </div>

          <label className="block">
            <span className="sr-only">
              {bulkMode === 'percent' ? 'Percentage' : 'Amount in rupees'}
            </span>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min="1"
                step="1"
                className="input w-28 !py-2 text-sm"
                placeholder={bulkMode === 'percent' ? 'e.g. 10' : 'e.g. 20'}
                value={bulkValue}
                onChange={(e) => setBulkValue(e.target.value)}
                aria-label={bulkMode === 'percent' ? 'Percentage' : 'Amount in rupees'}
              />
              <span className="text-sm font-semibold text-muted-ink" aria-hidden="true">
                {bulkMode === 'percent' ? '%' : '₹'}
              </span>
            </div>
          </label>

          <button
            type="button"
            onClick={() => void applyBulk()}
            disabled={bulkBusy || bulkInvalid || scopeVariants === 0}
            className="btn-primary !py-2.5 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {bulkBusy
              ? 'Applying…'
              : selected.size > 0
                ? `Apply to ${selected.size} selected`
                : 'Apply to all'}
          </button>

          {selected.size > 0 && (
            <button
              type="button"
              onClick={() => setSelected(new Set())}
              className="cursor-pointer text-xs font-semibold text-muted-ink transition duration-200 hover:text-ink"
            >
              Clear selection
            </button>
          )}
        </div>

        <p className="mt-3 text-xs text-muted-ink" aria-live="polite">
          {bulkPreview
            ? `Example: ${formatINR(bulkPreview.from)} → ${formatINR(bulkPreview.to)} per variant. Every selected variant moves by the same ${
                bulkMode === 'percent' ? 'percentage' : 'amount'
              }.`
            : bulkValue.trim() !== ''
              ? bulkMode === 'percent' && Number(bulkValue) > 100
                ? 'Percentage must be 100 or less.'
                : 'Enter a value greater than 0 to preview the change.'
              : 'Choose a type and value. With no selection the change applies to all products.'}
        </p>
      </section>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <SearchInput
          value={query}
          onChange={setQuery}
          label="Search products"
          placeholder="Search product or category…"
        />
        <FilterChips
          options={CATEGORY_FILTERS}
          value={statusFilter}
          onChange={setStatusFilter}
          label="Filter by status"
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
          <TableSkeleton rows={6} cols={5} />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<Tag size={40} weight="light" />}
            title={hasFilters ? 'No matching products' : 'No products yet'}
            description={
              hasFilters
                ? 'Try a different search term or clear the filters.'
                : 'Add products to manage their prices here.'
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
            <table className="w-full min-w-[860px] text-sm">
              <caption className="sr-only">
                Variant prices with inline editing and product selection for bulk updates
              </caption>
              <thead>
                <tr className="border-b border-line-soft bg-surface/60 text-left text-[11px] font-semibold uppercase tracking-wider text-muted-ink">
                  <th scope="col" className="px-4 py-3">
                    <label className="flex cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-[#16352B]"
                        checked={allVisibleSelected}
                        onChange={toggleAllVisible}
                        aria-label="Select all visible products"
                      />
                      Product
                    </label>
                  </th>
                  <th scope="col" className="px-4 py-3">Size</th>
                  <th scope="col" className="px-4 py-3">Current price</th>
                  <th scope="col" className="px-4 py-3">Compare-at</th>
                  <th scope="col" className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((product) =>
                  product.sizes.length === 0 ? (
                    <tr
                      key={product.id}
                      className="border-b border-line-soft/70 transition-colors hover:bg-surface/70"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-start gap-2.5">
                          <input
                            type="checkbox"
                            className="mt-1 h-4 w-4 cursor-not-allowed opacity-40"
                            disabled
                            aria-label={`${product.name} has no price variants`}
                          />
                          <span className="min-w-0">
                            <span className="block font-semibold text-ink">{product.name}</span>
                            <span className="block text-xs text-muted-ink">
                              {product.category ?? 'Uncategorised'}
                            </span>
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="chip bg-amber-soft text-amber">No variants</span>
                      </td>
                      <td className="px-4 py-3 text-muted-ink" colSpan={2}>
                        Add size variants from the Products page to set prices.
                      </td>
                      <td className="px-4 py-3">
                        <ProductStatusChip status={product.status} />
                      </td>
                    </tr>
                  ) : (
                    <Fragment key={product.id}>
                      {product.sizes.map((size, i) => {
                      const key = keyOf(product.id, size.label)
                      const draft = drafts[key] ?? String(size.price)
                      const dirty = draft !== String(size.price)
                      const saving = savingKey === key
                      return (
                        <tr
                          key={key}
                          className="border-b border-line-soft/70 transition-colors hover:bg-surface/70"
                        >
                          {i === 0 && (
                            <>
                              <td
                                rowSpan={product.sizes.length}
                                className="border-r border-line-soft/70 px-4 py-3 align-top"
                              >
                                <label className="flex cursor-pointer items-start gap-2.5">
                                  <input
                                    type="checkbox"
                                    className="mt-1 h-4 w-4 accent-[#16352B]"
                                    checked={selected.has(product.id)}
                                    onChange={() => toggleSelected(product.id)}
                                    aria-label={`Select ${product.name} for bulk update`}
                                  />
                                  <span className="min-w-0">
                                    <span className="block font-semibold text-ink">
                                      {product.name}
                                    </span>
                                    <span className="block text-xs text-muted-ink">
                                      {product.category ?? 'Uncategorised'}
                                    </span>
                                  </span>
                                </label>
                              </td>
                              <td className="px-4 py-3">
                                <span className="chip bg-muted text-muted-ink">
                                  {size.label}
                                </span>
                                {size.isPopular && (
                                  <span className="chip ml-1.5 bg-accent-soft text-accent">
                                    Popular
                                  </span>
                                )}
                              </td>
                              <td className="px-4 py-3">
                                <div className="flex items-center gap-2">
                                  <label className="sr-only" htmlFor={`price-${key}`}>
                                    Price for {product.name} {size.label}
                                  </label>
                                  <input
                                    id={`price-${key}`}
                                    type="number"
                                    min="1"
                                    step="1"
                                    className={`input w-28 !py-2 text-sm tabular-nums ${
                                      dirty ? 'border-accent' : ''
                                    }`}
                                    value={draft}
                                    onChange={(e) =>
                                      setDrafts((prev) => ({ ...prev, [key]: e.target.value }))
                                    }
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter' && dirty && !saving)
                                        void handleSavePrice(product, size.label)
                                    }}
                                  />
                                  <button
                                    type="button"
                                    onClick={() => void handleSavePrice(product, size.label)}
                                    disabled={!dirty || saving}
                                    className="btn-secondary !px-3 !py-2 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-40"
                                    aria-label={`Save price for ${product.name} ${size.label}`}
                                  >
                                    {saving ? 'Saving…' : 'Save'}
                                  </button>
                                </div>
                              </td>
                              <td className="px-4 py-3">
                                {i === 0 ? (
                                  product.discountPrice != null ? (
                                    <span className="font-medium text-muted-ink line-through">
                                      {formatINR(product.discountPrice)}
                                    </span>
                                  ) : (
                                    <span className="text-muted-ink">—</span>
                                  )
                                ) : (
                                  <span aria-hidden="true">·</span>
                                )}
                              </td>
                              <td className="px-4 py-3">
                                {i === 0 ? (
                                  <ProductStatusChip status={product.status} />
                                ) : (
                                  <span aria-hidden="true">·</span>
                                )}
                              </td>
                            </>
                          )}
                        </tr>
                      )
                    })}
                    </Fragment>
                  )
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {!loading && filtered.length > 0 && (
        <p className="mt-3 text-xs text-muted-ink">
          Showing {filtered.length} of {products.length} product
          {products.length === 1 ? '' : 's'} · {stats.variants} variants
        </p>
      )}

      {/* ── History ─────────────────────────────────────────────────────── */}
      <section className="mt-8" aria-labelledby="price-history-heading">
        <div className="mb-3 flex items-end justify-between gap-3">
          <div>
            <h2 id="price-history-heading" className="text-base font-semibold text-ink">
              Price history
            </h2>
            <p className="text-xs text-muted-ink">
              Every recorded change — manual edits, variant replacements and bulk updates.
            </p>
          </div>
        </div>

        {loading ? (
          <TableSkeleton rows={4} cols={5} />
        ) : history.length === 0 ? (
          <div className="rounded-xl border border-line-soft bg-card p-5">
            <p className="text-sm text-muted-ink">
              No price changes recorded yet. Edits made here will appear in this log.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-line-soft bg-card shadow-sm">
            <table className="w-full min-w-[720px] text-sm">
              <caption className="sr-only">Recent price changes</caption>
              <thead>
                <tr className="border-b border-line-soft bg-surface/60 text-left text-[11px] font-semibold uppercase tracking-wider text-muted-ink">
                  <th scope="col" className="px-4 py-3">When</th>
                  <th scope="col" className="px-4 py-3">Product</th>
                  <th scope="col" className="px-4 py-3">Size</th>
                  <th scope="col" className="px-4 py-3">Change</th>
                  <th scope="col" className="px-4 py-3">Source</th>
                </tr>
              </thead>
              <tbody>
                {history.slice(0, 25).map((h) => (
                  <tr
                    key={h.id}
                    className="border-b border-line-soft/70 last:border-b-0 hover:bg-surface/70"
                  >
                    <td className="whitespace-nowrap px-4 py-3 text-muted-ink">
                      {formatStamp(h.createdAt)}
                    </td>
                    <td className="px-4 py-3 font-medium text-ink">{h.productName}</td>
                    <td className="px-4 py-3">
                      <span className="chip bg-muted text-muted-ink">{h.sizeLabel}</span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 tabular-nums">
                      <span className="text-muted-ink line-through">
                        {formatINR(h.oldPrice)}
                      </span>{' '}
                      <span className="font-semibold text-ink">→ {formatINR(h.newPrice)}</span>
                    </td>
                    <td className="px-4 py-3">
                      <Pill
                        tone={
                          h.source === 'bulk'
                            ? 'accent'
                            : h.source === 'manual'
                              ? 'neutral'
                              : 'success'
                        }
                      >
                        {SOURCE_LABEL[h.source] ?? h.source}
                      </Pill>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!loading && history.length > 25 && (
          <p className="mt-2 text-xs text-muted-ink">
            Showing the latest 25 of {history.length} recorded changes.
          </p>
        )}
      </section>
    </div>
  )
}
