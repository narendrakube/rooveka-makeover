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
import {
  generateProductCodes,
  getAdminProductCodes,
  getAdminProducts,
} from '../../../lib/api'
import { formatDate } from '../../../lib/format'
import type { Product, ProductCodesResponse } from '../../../lib/types'
import { CodeStatusChip, Panel } from './shared'
import { copyText } from './utils'
import { useDebouncedValue } from './useDebouncedValue'

const PAGE_SIZE = 20

const STATUS_OPTIONS = [
  { value: '', label: 'All status' },
  { value: 'active', label: 'Active' },
  { value: 'generated', label: 'Generated' },
  { value: 'redeemed', label: 'Redeemed' },
  { value: 'expired', label: 'Expired' },
  { value: 'cancelled', label: 'Cancelled' },
]

interface GenerateForm {
  productId: string
  quantity: string
  batchLabel: string
  status: string
  expiresAt: string
}

const EMPTY_FORM: GenerateForm = {
  productId: '',
  quantity: '50',
  batchLabel: '',
  status: 'active',
  expiresAt: '',
}

export function CodesTab() {
  const [data, setData] = useState<ProductCodesResponse | null>(null)
  const [products, setProducts] = useState<Product[]>([])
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
    getAdminProductCodes({
      page,
      limit: PAGE_SIZE,
      search,
      status: statusFilter,
      productId: productFilter,
    })
      .then(setData)
      .catch((err: unknown) =>
        setError(err instanceof Error ? err.message : 'Could not load product codes.'),
      )
      .finally(() => setLoading(false))
  }, [page, search, statusFilter, productFilter])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    getAdminProducts()
      .then(setProducts)
      .catch(() => setProducts([]))
  }, [])

  const codes = data?.codes ?? []
  const total = data?.total ?? 0
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const hasFilters = query.trim() !== '' || statusFilter !== '' || productFilter !== ''

  const submit = async () => {
    const quantity = Number(form.quantity)
    if (!form.productId) return setFormError('Choose a product first.')
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10000)
      return setFormError('Quantity must be a whole number between 1 and 10000.')

    setSaving(true)
    setFormError('')
    try {
      const res = await generateProductCodes({
        productId: form.productId,
        quantity,
        batchLabel: form.batchLabel.trim() || undefined,
        status: form.status,
        expiresAt: form.expiresAt || undefined,
      })
      setLiveMessage(
        `${res.generated} code${res.generated === 1 ? '' : 's'} generated in batch ${res.batchLabel}.`,
      )
      setOpen(false)
      setForm(EMPTY_FORM)
      load()
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not generate codes.')
    } finally {
      setSaving(false)
    }
    return undefined
  }

  const handleCopy = async (code: string) => {
    const ok = await copyText(code)
    setLiveMessage(ok ? `Copied ${code} to the clipboard.` : `Code: ${code}`)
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
          <h2 className="text-xl font-semibold text-ink sm:text-2xl">Coupon / product codes</h2>
          <p className="mt-1 text-sm text-muted-ink">
            {loading || !data ? 'Loading…' : `${total.toLocaleString('en-IN')} code(s) generated`}
            {' — printed on packages and entered by customers in My Rewards.'}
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
          label="Search product codes"
          placeholder="Search codes, batches…"
        />
        <label className="sr-only" htmlFor="codes-status">
          Filter by code status
        </label>
        <select
          id="codes-status"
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
        <label className="sr-only" htmlFor="codes-product">
          Filter by product
        </label>
        <select
          id="codes-product"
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
          aria-label="Reload codes"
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
            title={hasFilters ? 'No matching codes' : 'No codes generated yet'}
            description={
              hasFilters
                ? 'Try a different code or batch label, or clear the filters.'
                : 'Generate a batch of codes for a product — customers enter them in My Rewards.'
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
            <table className="w-full min-w-[940px] text-sm">
              <caption className="sr-only">Product code batches with status and actions</caption>
              <thead>
                <tr className="border-b border-line-soft bg-surface/60 text-left text-[11px] font-semibold uppercase tracking-wider text-muted-ink">
                  <th scope="col" className="px-4 py-3">Code</th>
                  <th scope="col" className="px-4 py-3">Product</th>
                  <th scope="col" className="px-4 py-3">Batch</th>
                  <th scope="col" className="px-4 py-3">Status</th>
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
                    <td className="px-4 py-3 text-ink">{code.productName || code.productId}</td>
                    <td className="px-4 py-3 text-muted-ink">{code.batchLabel || '—'}</td>
                    <td className="px-4 py-3">
                      <CodeStatusChip status={code.status} />
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-muted-ink">
                      {formatDate(code.expiresAt)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-muted-ink">
                      {formatDate(code.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void handleCopy(code.code)}
                          aria-label={`Copy code ${code.code}`}
                          title="Copy code"
                          className="cursor-pointer rounded-lg p-2 text-muted-ink transition duration-200 hover:bg-muted hover:text-ink"
                        >
                          <Copy size={16} aria-hidden="true" />
                        </button>
                      </div>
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
        title="Generate product codes"
        description="Codes are unique, printed on packages, and verified when customers enter them."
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
            <label className="field-label" htmlFor="code-product">
              Product
            </label>
            <select
              id="code-product"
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
              <label className="field-label" htmlFor="code-quantity">
                Quantity (max 10,000)
              </label>
              <input
                id="code-quantity"
                type="number"
                min={1}
                max={10000}
                step={1}
                className="input"
                value={form.quantity}
                onChange={(e) => setForm((f) => ({ ...f, quantity: e.target.value }))}
              />
            </div>
            <div>
              <label className="field-label" htmlFor="code-batch">
                Batch label <span className="text-muted-ink">(optional)</span>
              </label>
              <input
                id="code-batch"
                className="input"
                value={form.batchLabel}
                onChange={(e) => setForm((f) => ({ ...f, batchLabel: e.target.value }))}
                placeholder="Auto-generated if empty"
              />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="field-label" htmlFor="code-status">
                Status
              </label>
              <select
                id="code-status"
                className="input cursor-pointer"
                value={form.status}
                onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
              >
                <option value="active">Active</option>
                <option value="generated">Generated</option>
              </select>
            </div>
            <div>
              <label className="field-label" htmlFor="code-expires">
                Expires <span className="text-muted-ink">(optional)</span>
              </label>
              <input
                id="code-expires"
                type="date"
                className="input"
                value={form.expiresAt}
                onChange={(e) => setForm((f) => ({ ...f, expiresAt: e.target.value }))}
              />
            </div>
          </div>
          <Panel className="!p-3">
            <p className="text-xs text-muted-ink">
              Generated codes are shown on the confirmation and can be copied from the table. Keep
              batches labelled so stockists can trace prints.
            </p>
          </Panel>
        </div>
      </Modal>
    </div>
  )
}
