import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowsClockwise, CaretDown, Copy, Gift } from '@phosphor-icons/react'
import { EmptyState, ErrorBanner } from '../../../components/ui'
import { Modal } from '../../../components/admin/Modal'
import {
  LiveMessage,
  Pagination,
  SearchInput,
  TableSkeleton,
} from '../../../components/admin/ui'
import { getAdminRedemptions, getAdminRewardPrograms, updateRedemptionStatus } from '../../../lib/api'
import { formatDateTime } from '../../../lib/format'
import type {
  AdminRedemption,
  AdminRedemptionsResponse,
  AdminRewardProgram,
  RewardProgramsResponse,
} from '../../../lib/types'
import { RedemptionStatusChip } from './shared'
import { copyText } from './utils'
import { useDebouncedValue } from './useDebouncedValue'

const PAGE_SIZE = 20

const OPEN_STATUSES = new Set(['qualified', 'pending_choice', 'pending_fulfillment'])

const STATUS_OPTIONS = [
  { value: '', label: 'All status' },
  { value: 'qualified', label: 'Qualified' },
  { value: 'pending_choice', label: 'Pending choice' },
  { value: 'pending_fulfillment', label: 'Pending fulfilment' },
  { value: 'fulfilled', label: 'Fulfilled' },
  { value: 'redeemed', label: 'Redeemed' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'expired', label: 'Expired' },
]

const TYPE_LABEL: Record<string, string> = {
  delivery: 'Delivery',
  shop_collection: 'Shop collection',
}

export function RedemptionsTab() {
  const [data, setData] = useState<AdminRedemptionsResponse | null>(null)
  const [programs, setPrograms] = useState<AdminRewardProgram[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const search = useDebouncedValue(query.trim())
  const [statusFilter, setStatusFilter] = useState('')
  const [programFilter, setProgramFilter] = useState('')
  const [page, setPage] = useState(1)
  const [expandedId, setExpandedId] = useState<number | null>(null)
  const [liveMessage, setLiveMessage] = useState('')
  const [busyId, setBusyId] = useState<number | null>(null)
  const [pendingAction, setPendingAction] = useState<{
    redemption: AdminRedemption
    status: 'cancelled' | 'expired'
  } | null>(null)
  const [acting, setActing] = useState(false)

  const load = useCallback(() => {
    setLoading(true)
    setError('')
    getAdminRedemptions({
      page,
      limit: PAGE_SIZE,
      search,
      status: statusFilter,
      programId: programFilter,
    })
      .then(setData)
      .catch((err: unknown) =>
        setError(err instanceof Error ? err.message : 'Could not load redemptions.'),
      )
      .finally(() => setLoading(false))
  }, [page, search, statusFilter, programFilter])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    getAdminRewardPrograms({ limit: 50 })
      .then((res: RewardProgramsResponse) => setPrograms(res.programs))
      .catch(() => setPrograms([]))
  }, [])

  const redemptions = data?.redemptions ?? []
  const total = data?.total ?? 0
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const hasFilters = query.trim() !== '' || statusFilter !== '' || programFilter !== ''

  const programById = useMemo(() => {
    const map = new Map<number, AdminRewardProgram>()
    for (const program of programs) map.set(program.id, program)
    return map
  }, [programs])

  const confirmAction = async () => {
    if (!pendingAction) return
    setActing(true)
    setBusyId(pendingAction.redemption.id)
    setError('')
    try {
      await updateRedemptionStatus(pendingAction.redemption.id, pendingAction.status)
      setLiveMessage(
        `${pendingAction.redemption.customerRewardCode} marked ${pendingAction.status}.`,
      )
      setPendingAction(null)
      load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update the redemption.')
      setPendingAction(null)
    } finally {
      setActing(false)
      setBusyId(null)
    }
  }

  const handleCopy = async (code: string) => {
    const ok = await copyText(code)
    setLiveMessage(ok ? `Copied ${code} to the clipboard.` : `Reward code: ${code}`)
  }

  const clearFilters = () => {
    setQuery('')
    setStatusFilter('')
    setProgramFilter('')
    setPage(1)
  }

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h2 className="text-xl font-semibold text-ink sm:text-2xl">Reward redemptions</h2>
          <p className="mt-1 text-sm text-muted-ink">
            {loading || !data ? 'Loading…' : `${total} redemption(s) total`}
            {' — reward codes issued to customers, their eligibility and fulfilment history.'}
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          disabled={loading}
          className="btn-secondary !py-2.5 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <ArrowsClockwise size={15} className="inline" aria-hidden="true" /> Reload
        </button>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <SearchInput
          value={query}
          onChange={(value) => {
            setQuery(value)
            setPage(1)
          }}
          label="Search redemptions"
          placeholder="Search by code, customer, program…"
        />
        <label className="sr-only" htmlFor="redemption-status">
          Filter by redemption status
        </label>
        <select
          id="redemption-status"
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
        <label className="sr-only" htmlFor="redemption-program">
          Filter by program
        </label>
        <select
          id="redemption-program"
          className="cursor-pointer rounded-lg border border-line-soft bg-card px-3 py-2.5 text-sm font-medium text-ink transition duration-200 hover:border-sidebar/40 focus:border-sidebar focus:outline-none"
          value={programFilter}
          onChange={(e) => {
            setProgramFilter(e.target.value)
            setPage(1)
          }}
        >
          <option value="">All programs</option>
          {programs.map((program) => (
            <option key={program.id} value={program.id}>
              {program.name}
            </option>
          ))}
        </select>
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
          <TableSkeleton rows={8} cols={7} />
        ) : redemptions.length === 0 ? (
          <EmptyState
            icon={<Gift size={40} weight="light" />}
            title={hasFilters ? 'No matching redemptions' : 'No redemptions yet'}
            description={
              hasFilters
                ? 'Try a different code, customer or program, or clear the filters.'
                : 'Rewards appear here as soon as customers qualify through My Rewards.'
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
            <table className="w-full min-w-[1120px] text-sm">
              <caption className="sr-only">
                Reward redemptions with customer, program, eligibility and status
              </caption>
              <thead>
                <tr className="border-b border-line-soft bg-surface/60 text-left text-[11px] font-semibold uppercase tracking-wider text-muted-ink">
                  <th scope="col" className="px-4 py-3">Reward code</th>
                  <th scope="col" className="px-4 py-3">Customer</th>
                  <th scope="col" className="px-4 py-3">Program</th>
                  <th scope="col" className="px-4 py-3">Reward</th>
                  <th scope="col" className="px-4 py-3">Type</th>
                  <th scope="col" className="px-4 py-3">Status</th>
                  <th scope="col" className="px-4 py-3">Date</th>
                  <th scope="col" className="px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                {redemptions.map((redemption) => {
                  const expanded = expandedId === redemption.id
                  const detailId = `redemption-detail-${redemption.id}`
                  const program = programById.get(redemption.rewardProgramId)
                  const isOpen = OPEN_STATUSES.has(redemption.status)
                  return (
                    <Fragment key={redemption.id}>
                      <tr
                        className={`border-b border-line-soft/70 transition-colors hover:bg-surface/70 ${
                          expanded ? 'bg-surface/60' : ''
                        }`}
                      >
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => setExpandedId(expanded ? null : redemption.id)}
                            aria-expanded={expanded}
                            aria-controls={detailId}
                            className="flex cursor-pointer items-center gap-2 text-left font-mono text-sm font-semibold text-sidebar transition duration-200 hover:text-accent"
                          >
                            <CaretDown
                              size={14}
                              aria-hidden="true"
                              className={`transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`}
                            />
                            {redemption.customerRewardCode}
                          </button>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-ink">
                            {redemption.customerName || '—'}
                          </p>
                          <p className="truncate text-xs text-muted-ink">
                            {redemption.customerEmail}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-muted-ink">
                          {redemption.programName || '—'}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-ink">
                            {redemption.rewardProductName || '—'}
                          </p>
                          <p className="text-xs text-muted-ink">
                            {program
                              ? `Requires ${program.requiredQuantity} code${program.requiredQuantity === 1 ? '' : 's'}`
                              : 'Eligibility: program removed'}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-muted-ink">
                          {redemption.fulfillmentType
                            ? (TYPE_LABEL[redemption.fulfillmentType] ?? redemption.fulfillmentType)
                            : '—'}
                        </td>
                        <td className="px-4 py-3">
                          <RedemptionStatusChip status={redemption.status} />
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-muted-ink">
                          {formatDateTime(redemption.createdAt)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void handleCopy(redemption.customerRewardCode)}
                              aria-label={`Copy reward code ${redemption.customerRewardCode}`}
                              title="Copy reward code"
                              className="cursor-pointer rounded-lg p-2 text-muted-ink transition duration-200 hover:bg-muted hover:text-ink"
                            >
                              <Copy size={16} aria-hidden="true" />
                            </button>
                            <label className="sr-only" htmlFor={`redemption-action-${redemption.id}`}>
                              Change status for {redemption.customerRewardCode}
                            </label>
                            <select
                              id={`redemption-action-${redemption.id}`}
                              className="cursor-pointer rounded-lg border border-line-soft bg-card px-2.5 py-2 text-xs font-semibold text-ink transition duration-200 hover:border-sidebar/40 focus:border-sidebar focus:outline-none"
                              value={redemption.status}
                              disabled={busyId === redemption.id}
                              onChange={(e) => {
                                const next = e.target.value
                                if (next === redemption.status) return
                                setPendingAction({
                                  redemption,
                                  status: next as 'cancelled' | 'expired',
                                })
                              }}
                              aria-label={`Status for ${redemption.customerRewardCode}`}
                            >
                              {STATUS_OPTIONS.filter((opt) =>
                                [redemption.status, 'cancelled', 'expired'].includes(opt.value),
                              ).map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                            {busyId === redemption.id && (
                              <span className="text-xs text-muted-ink">Saving…</span>
                            )}
                          </div>
                        </td>
                      </tr>
                      {expanded && (
                        <tr id={detailId} className="border-b border-line-soft/70 bg-surface/50">
                          <td colSpan={8} className="px-4 py-4">
                            <div className="grid gap-6 md:grid-cols-3">
                              <div>
                                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-ink">
                                  Eligibility
                                </p>
                                <ul className="mt-2 space-y-1 text-sm text-ink">
                                  <li>
                                    <span className="text-muted-ink">Requirement: </span>
                                    {program
                                      ? `${program.requiredQuantity} × ${program.triggerProductName || program.triggerProductId} codes`
                                      : 'Program no longer exists'}
                                  </li>
                                  <li>
                                    <span className="text-muted-ink">Program: </span>
                                    {redemption.programName || '—'}
                                    {program && (
                                      <span
                                        className={`chip ml-2 ${
                                          program.isActive
                                            ? 'bg-success/10 text-success'
                                            : 'bg-muted text-muted-ink'
                                        }`}
                                      >
                                        {program.isActive ? 'Active' : 'Inactive'}
                                      </span>
                                    )}
                                  </li>
                                  <li>
                                    <span className="text-muted-ink">Expiry: </span>
                                    {program?.expiryDate ?? 'No expiry'}
                                  </li>
                                  <li>
                                    <span className="text-muted-ink">Program redemptions: </span>
                                    {program ? program.currentRedemptions : '—'}
                                  </li>
                                </ul>
                              </div>
                              <div>
                                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-ink">
                                  Customer &amp; fulfilment
                                </p>
                                <ul className="mt-2 space-y-1 text-sm text-ink">
                                  <li>{redemption.customerName || '—'}</li>
                                  <li className="text-muted-ink">{redemption.customerEmail}</li>
                                  <li>
                                    <span className="text-muted-ink">Fulfilment: </span>
                                    {redemption.fulfillmentType
                                      ? (TYPE_LABEL[redemption.fulfillmentType] ??
                                        redemption.fulfillmentType)
                                      : 'Not chosen yet'}
                                  </li>
                                  <li>
                                    <span className="text-muted-ink">Shop code: </span>
                                    <span className="font-mono font-semibold">
                                      {redemption.shopVerificationCode || '—'}
                                    </span>
                                  </li>
                                  {redemption.shopName && (
                                    <li>
                                      <span className="text-muted-ink">Shop: </span>
                                      {redemption.shopName}
                                    </li>
                                  )}
                                </ul>
                              </div>
                              <div>
                                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-ink">
                                  History
                                </p>
                                <ul className="mt-2 space-y-1 text-sm text-ink">
                                  <li>
                                    <span className="text-muted-ink">Issued: </span>
                                    {formatDateTime(redemption.createdAt)}
                                  </li>
                                  <li>
                                    <span className="text-muted-ink">Verified: </span>
                                    {redemption.verifiedAt
                                      ? formatDateTime(redemption.verifiedAt)
                                      : '—'}
                                  </li>
                                  <li>
                                    <span className="text-muted-ink">Handover: </span>
                                    {redemption.handoverAt
                                      ? formatDateTime(redemption.handoverAt)
                                      : '—'}
                                  </li>
                                  <li className="break-all">
                                    <span className="text-muted-ink">UID: </span>
                                    <span className="font-mono text-xs">
                                      {redemption.redemptionUid}
                                    </span>
                                  </li>
                                </ul>
                                {isOpen && (
                                  <div className="mt-3 flex flex-wrap gap-2">
                                    <button
                                      type="button"
                                      className="btn-secondary !px-3 !py-2 text-xs font-semibold"
                                      onClick={() =>
                                        setPendingAction({ redemption, status: 'cancelled' })
                                      }
                                    >
                                      Cancel redemption
                                    </button>
                                    <button
                                      type="button"
                                      className="btn-ghost !px-3 !py-2 text-xs font-semibold text-danger"
                                      onClick={() =>
                                        setPendingAction({ redemption, status: 'expired' })
                                      }
                                    >
                                      Mark expired
                                    </button>
                                  </div>
                                )}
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

      {!loading && redemptions.length > 0 && (
        <Pagination
          page={page}
          totalPages={totalPages}
          total={total}
          pageSize={PAGE_SIZE}
          onChange={setPage}
        />
      )}

      <Modal
        open={pendingAction !== null}
        onClose={() => setPendingAction(null)}
        title={
          pendingAction?.status === 'expired' ? 'Mark redemption expired?' : 'Cancel redemption?'
        }
        description="The customer loses this reward immediately."
        footer={
          <>
            <button
              type="button"
              className="btn-ghost !py-2.5"
              onClick={() => setPendingAction(null)}
              disabled={acting}
            >
              Keep as is
            </button>
            <button
              type="button"
              className="btn !py-2.5 bg-danger text-white hover:opacity-90"
              onClick={() => void confirmAction()}
              disabled={acting}
            >
              {acting
                ? 'Saving…'
                : pendingAction?.status === 'expired'
                  ? 'Mark expired'
                  : 'Cancel redemption'}
            </button>
          </>
        }
      >
        <p className="text-sm text-ink">
          Reward code{' '}
          <span className="font-mono font-semibold">
            {pendingAction?.redemption.customerRewardCode}
          </span>{' '}
          for <span className="font-semibold">{pendingAction?.redemption.customerName}</span> (
          {pendingAction?.redemption.customerEmail}) will be marked{' '}
          <span className="font-semibold">{pendingAction?.status}</span>. Codes they entered stay
          consumed — this cannot be undone.
        </p>
      </Modal>
    </div>
  )
}
