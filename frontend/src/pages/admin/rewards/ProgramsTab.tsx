import { useCallback, useEffect, useState } from 'react'
import {
  ArrowsClockwise,
  Gift,
  PencilSimple,
  Power,
  Plus,
  Ticket,
  Trash,
} from '@phosphor-icons/react'
import { EmptyState, ErrorBanner } from '../../../components/ui'
import { Modal } from '../../../components/admin/Modal'
import {
  FilterChips,
  LiveMessage,
  Pagination,
  SearchInput,
  TableSkeleton,
} from '../../../components/admin/ui'
import {
  createRewardProgram,
  deleteRewardProgram,
  getAdminProducts,
  getAdminRewardPrograms,
  updateRewardProgram,
} from '../../../lib/api'
import type { AdminRewardProgram, Product, RewardProgramsResponse } from '../../../lib/types'
import { Panel } from './shared'
import { useDebouncedValue } from './useDebouncedValue'

const PAGE_SIZE = 10

const STATUS_FILTERS = [
  { value: '', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
]

interface ProgramForm {
  name: string
  description: string
  triggerProductId: string
  requiredQuantity: string
  rewardProductName: string
  rewardDescription: string
  expiryDate: string
  maxTotalRedemptions: string
}

const EMPTY_FORM: ProgramForm = {
  name: '',
  description: '',
  triggerProductId: '',
  requiredQuantity: '3',
  rewardProductName: '',
  rewardDescription: '',
  expiryDate: '',
  maxTotalRedemptions: '',
}

function toForm(program: AdminRewardProgram): ProgramForm {
  return {
    name: program.name,
    description: program.description ?? '',
    triggerProductId: program.triggerProductId ?? '',
    requiredQuantity: String(program.requiredQuantity),
    rewardProductName: program.rewardProductName,
    rewardDescription: program.rewardDescription ?? '',
    expiryDate: program.expiryDate ?? '',
    maxTotalRedemptions: program.maxTotalRedemptions ? String(program.maxTotalRedemptions) : '',
  }
}

export function ProgramsTab() {
  const [data, setData] = useState<RewardProgramsResponse | null>(null)
  const [products, setProducts] = useState<Product[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const search = useDebouncedValue(query.trim())
  const [statusFilter, setStatusFilter] = useState('')
  const [page, setPage] = useState(1)
  const [liveMessage, setLiveMessage] = useState('')
  const [busyId, setBusyId] = useState<number | null>(null)

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<AdminRewardProgram | null>(null)
  const [form, setForm] = useState<ProgramForm>(EMPTY_FORM)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<AdminRewardProgram | null>(null)
  const [deleting, setDeleting] = useState(false)

  const load = useCallback(() => {
    setLoading(true)
    setError('')
    getAdminRewardPrograms({ page, limit: PAGE_SIZE, search, status: statusFilter })
      .then(setData)
      .catch((err: unknown) =>
        setError(err instanceof Error ? err.message : 'Could not load reward programs.'),
      )
      .finally(() => setLoading(false))
  }, [page, search, statusFilter])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    getAdminProducts()
      .then(setProducts)
      .catch(() => setProducts([]))
  }, [])

  const programs = data?.programs ?? []
  const total = data?.total ?? 0
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const hasFilters = query.trim() !== '' || statusFilter !== ''

  const openCreate = () => {
    setEditing(null)
    setForm(EMPTY_FORM)
    setFormError('')
    setFormOpen(true)
  }

  const openEdit = (program: AdminRewardProgram) => {
    setEditing(program)
    setForm(toForm(program))
    setFormError('')
    setFormOpen(true)
  }

  const submitForm = async () => {
    const requiredQuantity = Number(form.requiredQuantity)
    if (!form.name.trim()) return setFormError('Program name is required.')
    if (!form.triggerProductId) return setFormError('Trigger product is required.')
    if (!Number.isInteger(requiredQuantity) || requiredQuantity < 1)
      return setFormError('Required quantity must be a whole number of 1 or more.')
    if (!form.rewardProductName.trim()) return setFormError('Reward product name is required.')

    const payload: Record<string, unknown> = {
      name: form.name.trim(),
      description: form.description.trim(),
      triggerProductId: form.triggerProductId,
      requiredQuantity,
      rewardProductName: form.rewardProductName.trim(),
      rewardDescription: form.rewardDescription.trim(),
      expiryDate: form.expiryDate || null,
      maxTotalRedemptions: form.maxTotalRedemptions ? Number(form.maxTotalRedemptions) : null,
    }

    setSaving(true)
    setFormError('')
    try {
      if (editing) {
        await updateRewardProgram({ id: editing.id, ...payload })
        setLiveMessage(`${form.name.trim()} updated.`)
      } else {
        await createRewardProgram(payload)
        setLiveMessage(`${form.name.trim()} created.`)
      }
      setFormOpen(false)
      load()
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save the program.')
    } finally {
      setSaving(false)
    }
    return undefined
  }

  const toggleActive = async (program: AdminRewardProgram) => {
    setBusyId(program.id)
    setLiveMessage('')
    setError('')
    try {
      await updateRewardProgram({ id: program.id, isActive: !program.isActive })
      setData((prev) =>
        prev
          ? {
              ...prev,
              programs: prev.programs.map((p) =>
                p.id === program.id ? { ...p, isActive: !program.isActive } : p,
              ),
            }
          : prev,
      )
      setLiveMessage(
        `${program.name} is now ${!program.isActive ? 'active' : 'inactive'}.`,
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : `Could not update ${program.name}.`)
    } finally {
      setBusyId(null)
    }
  }

  const confirmDelete = async () => {
    if (!pendingDelete) return
    setDeleting(true)
    setError('')
    try {
      await deleteRewardProgram(pendingDelete.id)
      setLiveMessage(`${pendingDelete.name} deleted.`)
      setPendingDelete(null)
      load()
    } catch (err) {
      setError(err instanceof Error ? err.message : `Could not delete ${pendingDelete.name}.`)
      setPendingDelete(null)
    } finally {
      setDeleting(false)
    }
  }

  const clearFilters = () => {
    setQuery('')
    setStatusFilter('')
    setPage(1)
  }

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h2 className="text-xl font-semibold text-ink sm:text-2xl">Reward programs</h2>
          <p className="mt-1 text-sm text-muted-ink">
            Buy N trigger products, get a free reward — each program lists its trigger, requirement
            and how many rewards it has handed out.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="btn-secondary !py-2.5 disabled:cursor-not-allowed disabled:opacity-60"
            aria-label="Reload reward programs"
          >
            <ArrowsClockwise size={15} aria-hidden="true" /> Reload
          </button>
          <button type="button" onClick={openCreate} className="btn-primary !py-2.5">
            <Plus size={16} aria-hidden="true" /> Create program
          </button>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <SearchInput
          value={query}
          onChange={(value) => {
            setQuery(value)
            setPage(1)
          }}
          label="Search reward programs"
          placeholder="Search programs, rewards…"
        />
        <FilterChips
          options={STATUS_FILTERS}
          value={statusFilter}
          onChange={(value) => {
            setStatusFilter(value)
            setPage(1)
          }}
          label="Filter programs by status"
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

      <div className="mt-3 space-y-3">
        {loading ? (
          <TableSkeleton rows={4} cols={5} />
        ) : programs.length === 0 ? (
          <EmptyState
            icon={<Gift size={40} weight="light" />}
            title={hasFilters ? 'No matching programs' : 'No reward programs yet'}
            description={
              hasFilters
                ? 'Try a different name or clear the filters.'
                : 'Create a program to start rewarding customers for repeat purchases.'
            }
            action={
              hasFilters ? (
                <button type="button" onClick={clearFilters} className="btn-secondary !py-2.5">
                  Clear filters
                </button>
              ) : (
                <button type="button" onClick={openCreate} className="btn-primary !py-2.5">
                  <Plus size={16} aria-hidden="true" /> Create program
                </button>
              )
            }
          />
        ) : (
          programs.map((program) => (
            <Panel key={program.id}>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-lg font-semibold text-ink">
                      {program.name}
                    </span>
                    <span
                      className={`chip ${
                        program.isActive ? 'bg-success/10 text-success' : 'bg-muted text-muted-ink'
                      }`}
                    >
                      {program.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </p>
                  {program.description && (
                    <p className="mt-1 text-sm text-muted-ink">{program.description}</p>
                  )}
                  <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5">
                    <span className="inline-flex items-center gap-1.5 text-sm text-muted-ink">
                      <Ticket size={15} aria-hidden="true" /> Trigger:{' '}
                      <span className="font-semibold text-ink">
                        {program.triggerProductName || program.triggerProductId || '—'}
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-sm text-muted-ink">
                      <span aria-hidden="true">#</span> Buy{' '}
                      <span className="font-semibold text-ink">
                        {program.requiredQuantity}×
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-sm text-muted-ink">
                      <Gift size={15} aria-hidden="true" /> Get:{' '}
                      <span className="font-semibold text-ink">{program.rewardProductName}</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-sm text-muted-ink">
                      <ArrowsClockwise size={15} aria-hidden="true" />
                      <span className="font-semibold text-ink">{program.currentRedemptions}</span>{' '}
                      redeemed
                    </span>
                    {program.expiryDate && (
                      <span className="text-sm text-muted-ink">
                        Expires:{' '}
                        <span className="font-semibold text-ink">{program.expiryDate}</span>
                      </span>
                    )}
                    {program.maxTotalRedemptions !== null && (
                      <span className="text-sm text-muted-ink">
                        Cap:{' '}
                        <span className="font-semibold text-ink">
                          {program.currentRedemptions}/{program.maxTotalRedemptions}
                        </span>
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => void toggleActive(program)}
                    disabled={busyId === program.id}
                    aria-label={`${program.isActive ? 'Deactivate' : 'Activate'} ${program.name}`}
                    title={program.isActive ? 'Deactivate' : 'Activate'}
                    className="cursor-pointer rounded-lg p-2 text-success transition duration-200 hover:bg-success/10 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Power size={18} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(program)}
                    aria-label={`Edit ${program.name}`}
                    title="Edit"
                    className="cursor-pointer rounded-lg p-2 text-accent transition duration-200 hover:bg-accent-soft"
                  >
                    <PencilSimple size={18} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingDelete(program)}
                    aria-label={`Delete ${program.name}`}
                    title="Delete"
                    className="cursor-pointer rounded-lg p-2 text-danger transition duration-200 hover:bg-danger/10"
                  >
                    <Trash size={18} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </Panel>
          ))
        )}
      </div>

      {!loading && programs.length > 0 && (
        <Pagination
          page={page}
          totalPages={totalPages}
          total={total}
          pageSize={PAGE_SIZE}
          onChange={setPage}
        />
      )}

      {/* Create / edit program */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Edit reward program' : 'Create reward program'}
        description="Customers qualify by entering codes for the trigger product."
        wide
        footer={
          <>
            <button
              type="button"
              className="btn-ghost !py-2.5"
              onClick={() => setFormOpen(false)}
              disabled={saving}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn-primary !py-2.5"
              onClick={() => void submitForm()}
              disabled={saving}
            >
              {saving ? 'Saving…' : editing ? 'Save changes' : 'Create program'}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          {formError && (
            <p role="alert" className="rounded-lg border border-danger/30 bg-danger/5 p-3 text-sm text-danger">
              {formError}
            </p>
          )}
          <div>
            <label className="field-label" htmlFor="program-name">
              Program name
            </label>
            <input
              id="program-name"
              className="input"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="Hot Chocolate Rewards"
            />
          </div>
          <div>
            <label className="field-label" htmlFor="program-description">
              Description <span className="text-muted-ink">(optional)</span>
            </label>
            <input
              id="program-description"
              className="input"
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="Enter 3 Hot Chocolate codes to unlock a free Coffee Whisker"
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="field-label" htmlFor="program-trigger">
                Trigger product
              </label>
              <select
                id="program-trigger"
                className="input cursor-pointer"
                value={form.triggerProductId}
                onChange={(e) => setForm((f) => ({ ...f, triggerProductId: e.target.value }))}
              >
                <option value="">Select a product…</option>
                {products.map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label" htmlFor="program-qty">
                Codes required
              </label>
              <input
                id="program-qty"
                type="number"
                min={1}
                step={1}
                className="input"
                value={form.requiredQuantity}
                onChange={(e) => setForm((f) => ({ ...f, requiredQuantity: e.target.value }))}
              />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="field-label" htmlFor="program-reward">
                Reward product name
              </label>
              <input
                id="program-reward"
                className="input"
                value={form.rewardProductName}
                onChange={(e) => setForm((f) => ({ ...f, rewardProductName: e.target.value }))}
                placeholder="Coffee Whisker"
              />
            </div>
            <div>
              <label className="field-label" htmlFor="program-expiry">
                Expiry date <span className="text-muted-ink">(optional)</span>
              </label>
              <input
                id="program-expiry"
                type="date"
                className="input"
                value={form.expiryDate}
                onChange={(e) => setForm((f) => ({ ...f, expiryDate: e.target.value }))}
              />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="field-label" htmlFor="program-reward-desc">
                Reward description <span className="text-muted-ink">(optional)</span>
              </label>
              <input
                id="program-reward-desc"
                className="input"
                value={form.rewardDescription}
                onChange={(e) => setForm((f) => ({ ...f, rewardDescription: e.target.value }))}
              />
            </div>
            <div>
              <label className="field-label" htmlFor="program-cap">
                Max redemptions <span className="text-muted-ink">(optional)</span>
              </label>
              <input
                id="program-cap"
                type="number"
                min={1}
                step={1}
                className="input"
                value={form.maxTotalRedemptions}
                onChange={(e) => setForm((f) => ({ ...f, maxTotalRedemptions: e.target.value }))}
                placeholder="No cap"
              />
            </div>
          </div>
        </div>
      </Modal>

      {/* Delete confirmation — spells out the cascade */}
      <Modal
        open={pendingDelete !== null}
        onClose={() => setPendingDelete(null)}
        title="Delete reward program?"
        description="This permanently removes the program."
        footer={
          <>
            <button
              type="button"
              className="btn-ghost !py-2.5"
              onClick={() => setPendingDelete(null)}
              disabled={deleting}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn !py-2.5 bg-danger text-white hover:opacity-90"
              onClick={() => void confirmDelete()}
              disabled={deleting}
            >
              {deleting ? 'Deleting…' : 'Delete program'}
            </button>
          </>
        }
      >
        <p className="text-sm text-ink">
          <span className="font-semibold">{pendingDelete?.name}</span> will be removed along with
          every redemption that belongs to it (the database cascades). Codes already entered stay in
          the gift pool but will no longer qualify for this reward. This cannot be undone.
        </p>
      </Modal>
    </div>
  )
}
