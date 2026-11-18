import { useCallback, useEffect, useState } from 'react'
import { ArrowsClockwise } from '@phosphor-icons/react'
import { ErrorBanner } from '../../../components/ui'
import { AdminStat, StatsRow } from '../../../components/admin/ui'
import { getRewardsStats } from '../../../lib/api'
import { formatDateTime } from '../../../lib/format'
import type { RewardsStatsResponse } from '../../../lib/types'
import { Panel } from './shared'

const ACTIVITY_LABEL: Record<string, string> = {
  create_program: 'Created a reward program',
  update_program: 'Updated a reward program',
  delete_program: 'Deleted a reward program',
  generate_codes: 'Generated product codes',
  generate_coupons: 'Generated gift-pool codes',
  update_redemption_cancelled: 'Cancelled a redemption',
  update_redemption_expired: 'Expired a redemption',
  activate_customer: 'Unblocked a customer',
  deactivate_customer: 'Blocked a customer',
  update_reward: 'Updated the active reward',
}

const BREAKDOWN = [
  { key: 'qualified', label: 'Qualified', tone: 'text-accent' },
  { key: 'pendingChoice', label: 'Pending choice', tone: 'text-amber' },
  { key: 'pendingFulfillment', label: 'Pending fulfilment', tone: 'text-sidebar' },
  { key: 'fulfilled', label: 'Fulfilled', tone: 'text-success' },
] as const

export function OverviewTab() {
  const [stats, setStats] = useState<RewardsStatsResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [updated, setUpdated] = useState('')

  const load = useCallback(() => {
    setLoading(true)
    setError('')
    getRewardsStats()
      .then((res) => {
        setStats(res)
        setUpdated(new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }))
      })
      .catch((err: unknown) =>
        setError(err instanceof Error ? err.message : 'Could not load rewards stats.'),
      )
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const r = stats?.redemptions
  const codes = stats?.codes
  const programs = stats?.programs

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h2 className="text-xl font-semibold text-ink sm:text-2xl">Rewards overview</h2>
          <p className="mt-1 text-sm text-muted-ink">
            Key metrics across all reward programs, codes and redemptions.
            {updated && <span className="text-muted-ink/80"> Updated {updated}</span>}
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          disabled={loading}
          className="btn-secondary !py-2.5 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <ArrowsClockwise size={15} className="inline" aria-hidden="true" /> Refresh
        </button>
      </div>

      {error && (
        <div className="mt-4">
          <ErrorBanner message={error} onRetry={load} />
        </div>
      )}

      <StatsRow>
        <AdminStat
          label="Reward programs"
          value={loading || !programs ? '—' : programs.total}
          badge={
            programs ? (
              <span className="inline-flex items-center rounded-full bg-success/10 px-2.5 py-1 text-xs font-semibold text-success">
                {programs.active} active
              </span>
            ) : undefined
          }
        />
        <AdminStat
          label="Product codes"
          value={loading || !codes ? '—' : codes.total}
          badge={
            codes ? (
              <span className="inline-flex items-center rounded-full bg-sidebar/10 px-2.5 py-1 text-xs font-semibold text-sidebar">
                {codes.active} active · {codes.redeemed} redeemed
              </span>
            ) : undefined
          }
        />
        <AdminStat
          label="Rewards generated"
          value={loading || !r ? '—' : r.total}
          tone="accent"
          badge={
            r ? (
              <span className="inline-flex items-center rounded-full bg-accent-soft px-2.5 py-1 text-xs font-semibold text-accent">
                {r.qualified} qualified
              </span>
            ) : undefined
          }
        />
        <AdminStat
          label="Rewards pending"
          value={loading || !r ? '—' : r.pendingChoice + r.pendingFulfillment}
          tone="amber"
          badge={
            r ? (
              <span className="inline-flex items-center rounded-full bg-amber-soft px-2.5 py-1 text-xs font-semibold text-amber">
                {r.pendingFulfillment} fulfilment · {r.pendingChoice} choice
              </span>
            ) : undefined
          }
        />
        <AdminStat
          label="Rewards fulfilled"
          value={loading || !r ? '—' : r.fulfilled}
          tone="success"
          badge={
            r ? (
              <span className="inline-flex items-center rounded-full bg-success/10 px-2.5 py-1 text-xs font-semibold text-success">
                {r.redeemed} redeemed
              </span>
            ) : undefined
          }
        />
        <AdminStat
          label="Shop redemptions"
          value={loading || !r ? '—' : r.shopCount}
          badge={
            stats ? (
              <span className="inline-flex items-center rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-muted-ink">
                {stats.shop.completed} completed · {stats.shop.pending} pending
              </span>
            ) : undefined
          }
        />
        <AdminStat
          label="Delivery redemptions"
          value={loading || !r ? '—' : r.deliveryCount}
          badge={
            r ? (
              <span className="inline-flex items-center rounded-full bg-sidebar/10 px-2.5 py-1 text-xs font-semibold text-sidebar">
                {r.deliveryCount} deliveries
              </span>
            ) : undefined
          }
        />
        <AdminStat
          label="Expired / cancelled"
          value={loading || !r ? '—' : r.expired + r.cancelled}
          tone={r && r.expired + r.cancelled > 0 ? 'danger' : 'default'}
          badge={
            r ? (
              <span className="inline-flex items-center rounded-full bg-danger/10 px-2.5 py-1 text-xs font-semibold text-danger">
                {r.expired} expired · {r.cancelled} cancelled
              </span>
            ) : undefined
          }
        />
      </StatsRow>

      <Panel
        title="Fulfilment breakdown"
        description="How rewards move from qualification to handover."
        className="mt-6"
      >
        <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
          {BREAKDOWN.map((item) => (
            <div key={item.key} className="text-center">
              <dt className="text-[11px] font-semibold uppercase tracking-wider text-muted-ink">
                {item.label}
              </dt>
              <dd className={`mt-1 text-2xl font-semibold tabular-nums ${item.tone}`}>
                {loading || !r ? '—' : r[item.key]}
              </dd>
            </div>
          ))}
        </dl>
      </Panel>

      <Panel
        title="Recent activity"
        description="Latest changes made from the admin dashboard."
        className="mt-6"
      >
        {loading ? (
          <ul className="mt-4 space-y-2" aria-hidden="true">
            {Array.from({ length: 4 }).map((_, i) => (
              <li key={i} className="h-4 w-2/3 animate-pulse rounded bg-muted" />
            ))}
          </ul>
        ) : !stats || stats.recentActivity.length === 0 ? (
          <p className="mt-3 text-sm text-muted-ink">No recent activity recorded yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-line-soft/70">
            {stats.recentActivity.map((entry) => (
              <li key={entry.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <span className="text-sm text-ink">
                  {ACTIVITY_LABEL[entry.action] ?? entry.action}
                </span>
                <span className="text-xs text-muted-ink">
                  {entry.userName} · {formatDateTime(entry.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  )
}
