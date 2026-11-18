import { useCallback, useEffect, useState } from 'react'
import { ArrowsClockwise, Copy, Plus, Ticket } from '@phosphor-icons/react'
import { EmptyState, ErrorBanner } from '../../../components/ui'
import { Modal } from '../../../components/admin/Modal'
import {
  LiveMessage,
  Pagination,
  SearchInput,
  TableSkeleton,
} from '../../../components/admin/ui'
import { generateGiftPoolCodes, getGiftPool } from '../../../lib/api'
import { formatDate, formatDateTime } from '../../../lib/format'
import type { GiftPoolResponse } from '../../../lib/types'
import { CodeStatusChip } from './shared'
import { copyText } from './utils'
import { useDebouncedValue } from './useDebouncedValue'

const PAGE_SIZE = 20

const STATUS_OPTIONS = [
  { value: '', label: 'All status' },
  { value: 'active', label: 'Available' },
  { value: 'inactive', label: 'Entered' },
  { value: 'expired', label: 'Expired' },
]

interface GenerateForm {
  productId: string
  quantity: string
  expiresAt: string
}

const EMPTY_FORM: GenerateForm = { productId: '', quantity: '50', expiresAt: '' }

export function GiftPoolTab() {
  const [data, setData] = useState<GiftPoolResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const search = useDebouncedValue(query.trim())
  const [statusFilter, setStatusFilter] = useState('')
  const [productFilter, setProductFilter] = useState('')
  const [page, setPage] = useState(1)
  const [liveMessage, setLiveMessage] = useState('')

  const [open, setOpen] = useState(false)
  const [form, setForm] = useState<GenerateForm>(EMPTY_FORM)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const load = useCallback(() => {
    setLoading(true)
    setError('')
    getGiftPool({
      page,
      limit: PAGE_SIZE,
      search,
      status: statusFilter,
      productId: productFilter,
    })
      .then(setData)
      .catch((err: unknown) =>
        setError(err instanceof Error ? err.message : 'Could not load the gift pool.'),
      )
      .finally(() => setLoading(false))
  }, [page, search, statusFilter, productFilter])

  useEffect(() => {
    load()
  }, [load])

  const codes = data?.codes ?? []
  const counts = data?.counts
  const products = data?.products ?? []
  const total = data?.total ?? 0
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const hasFilters = query.trim() !== '' || statusFilter !== '' || productFilter !== ''

  const submit = async () => {
    const quantity = Number(form.quantity)
    if (!form.productId) return setFormError('Choose a product first.')
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 500)
      return setFormError('Quantity must be a whole number between 1 and 500.')
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.expiresAt))
      return setFormError('Expiry date is required (YYYY-MM-DD).')

    setSaving(true)
    setFormError('')
    try {
      const res = await generateGiftPoolCodes({
        productId: form.productId,
        quantity,
        expiresAt: form.expiresAt,
      })
      setLiveMessage(res.message)
      setOpen(false)
      setForm(EMPTY_FORM)
      load()
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not generate gift codes.')
    } finally {
      setSaving(false)
    }
    return undefined
  }

  const handleCopy = async (code: string) => {
    const ok = await copyText(code)
    setLiveMessage(ok ? `Copied ${code} to the clipboard.` : `Gift code: ${code}`)
  }

  const clearFilters = () => {
    setQuery('')
    setStatusFilter('')
    setProductFilter('')
    setPage(1)
  }

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h2 className="text-xl font-semibold text-ink sm:text-2xl">Gift pool</h2>
          <p className="mt-1 text-sm text-muted-ink">
            {loading || !counts
              ? 'Loading…'
              : `${counts.total} code(s) in the pool · ${counts.active} available · ${counts.inactive} entered by customers · ${counts.expired} expired`}
          </p>
        </div>
        <button
          type="button"
          className="btn-primary !py-2.5"
          onClick={() => {
            setForm(EMPTY_FORM)
            setFormError('')
            setOpen(true)
          }}
        >
          <Plus size={16} aria-hidden="true" /> Generate codes
        </button>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <SearchInput
          value={query}
          onChange={(value) => {
            setQuery(value)
            setPage(1)
          }}
          label="Search gift pool codes"
          placeholder="Search codes, products, customers…"
        />
        <label className="sr-only" htmlFor="gift-status">
          Filter gift codes by status
        </label>
        <select
          id="gift-status"
          className="cursor-pointer rounded-lg border border-line-soft bg-card px-3 py-2.5 text-sm font-medium text-ink transition duration-200 hover:border-sidebar/40 focus:border-sidebar focus:outline-none"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value)
            setPage(1)
          }}
        >
          {STATUS_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <label className="sr-only" htmlFor="gift-product">
          Filter gift codes by product
        </label>
        <select
          id="gift-product"
          className="cursor-pointer rounded-lg border border-line-soft bg-card px-3 py-2.5 text-sm font-medium text-ink transition duration-200 hover:border-sidebar/40 focus:border-sidebar focus:outline-none"
          value={productFilter}
          onChange={(e) => {
            setProductFilter(e.target.value)
            setPage(1)
          }}
        >
          <option value="">All products</option>
          {products.map((product) => (
            <option key={product.id} value={product.id}>
              {product.name}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={load}
          disabled={loading}
          className="cursor-pointer rounded-lg p-2 text-muted-ink transition duration-200 hover:bg-muted hover:text-ink disabled:cursor-not-allowed disabled:opacity-50"
          aria-label="Reload gift pool"
        >
          <ArrowsClockwise size={18} aria-hidden="true" />
        </button>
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
          <TableSkeleton rows={8} cols={6} />
        ) : codes.length === 0 ? (
          <EmptyState
            icon={<Ticket size={40} weight="light" />}
            title={hasFilters ? 'No matching gift codes' : 'The gift pool is empty'}
            description={
              hasFilters
                ? 'Try a different code, product or customer, or clear the filters.'
                : 'Generate codes for a product — customers enter them to qualify for rewards.'
            }
            action={
              hasFilters ? (
                <button type="button" onClick={clearFilters} className="btn-secondary !py-2.5">
                  Clear filters
                </button>
              ) : (
                <button
                  type="button"
                  className="btn-primary !py-2.5"
                  onClick={() => {
                    setForm(EMPTY_FORM)
                    setFormError('')
                    setOpen(true)
                  }}
                >
                  <Plus size={16} aria-hidden="true" /> Generate codes
                </button>
              )
            }
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-line-soft bg-card shadow-sm">
            <table className="w-full min-w-[1040px] text-sm">
              <caption className="sr-only">
                Gift pool codes with status, customer attribution and expiry
              </caption>
              <thead>
                <tr className="border-b border-line-soft bg-surface/60 text-left text-[11px] font-semibold uppercase tracking-wider text-muted-ink">
                  <th scope="col" className="px-4 py-3">Code</th>
                  <th scope="col" className="px-4 py-3">Product</th>
                  <th scope="col" className="px-4 py-3">Status</th>
                  <th scope="col" className="px-4 py-3">Entered by</th>
                  <th scope="col" className="px-4 py-3">Entered at</th>
                  <th scope="col" className="px-4 py-3">Expires</th>
                  <th scope="col" className="px-4 py-3">Created</th>
                  <th scope="col" className="px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                {codes.map((code) => (
                  <tr
                    key={code.id}
                    className="border-b border-line-soft/70 transition-colors last:border-b-0 hover:bg-surface/70"
                  >
                    <td className="px-4 py-3 font-mono text-sm font-semibold text-sidebar">
                      {code.code}
                    </td>
                    <td className="px-4 py-3 text-ink">{code.productName || '—'}</td>
                    <td className="px-4 py-3">
                      <CodeStatusChip status={code.status} />
                    </td>
                    <td className="px-4 py-3">
                      {code.customerEmail ? (
                        <>
                          <p className="font-medium text-ink">{code.customerName}</p>
                          <p className="truncate text-xs text-muted-ink">{code.customerEmail}</p>
                        </>
                      ) : (
                        <span className="text-muted-ink">—</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-muted-ink">
                      {code.enteredAt ? formatDateTime(code.enteredAt) : '—'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-muted-ink">
                      {formatDate(code.expiresAt)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-muted-ink">
                      {formatDate(code.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => void handleCopy(code.code)}
                        aria-label={`Copy gift code ${code.code}`}
                        title="Copy code"
                        className="cursor-pointer rounded-lg p-2 text-muted-ink transition duration-200 hover:bg-muted hover:text-ink"
                      >
                        <Copy size={16} aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {!loading && codes.length > 0 && (
        <Pagination
          page={page}
          totalPages={totalPages}
          total={total}
          pageSize={PAGE_SIZE}
          onChange={setPage}
        />
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Generate gift-pool codes"
        description="Product-scoped codes customers enter in My Rewards. Maximum 500 per batch."
        footer={
          <>
            <button
              type="button"
              className="btn-ghost !py-2.5"
              onClick={() => setOpen(false)}
              disabled={saving}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn-primary !py-2.5"
              onClick={() => void submit()}
              disabled={saving}
            >
              {saving ? 'Generating…' : 'Generate'}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          {formError && (
            <p
              role="alert"
              className="rounded-lg border border-danger/30 bg-danger/5 p-3 text-sm text-danger"
            >
              {formError}
            </p>
          )}
          <div>
            <label className="field-label" htmlFor="gift-product-field">
              Product
            </label>
            <select
              id="gift-product-field"
              className="input cursor-pointer"
              value={form.productId}
              onChange={(e) => setForm((f) => ({ ...f, productId: e.target.value }))}
            >
              <option value="">Select a product…</option>
              {products.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="field-label" htmlFor="gift-quantity">
                Quantity (max 500)
              </label>
              <input
                id="gift-quantity"
                type="number"
                min={1}
                max={500}
                step={1}
                className="input"
                value={form.quantity}
                onChange={(e) => setForm((f) => ({ ...f, quantity: e.target.value }))}
              />
            </div>
            <div>
              <label className="field-label" htmlFor="gift-expires">
                Expires on
              </label>
              <input
                id="gift-expires"
                type="date"
                className="input"
                value={form.expiresAt}
                onChange={(e) => setForm((f) => ({ ...f, expiresAt: e.target.value }))}
              />
            </div>
          </div>
        </div>
      </Modal>
    </div>
  )
}
