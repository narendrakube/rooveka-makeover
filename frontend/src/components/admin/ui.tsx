import type { ReactNode } from 'react'
import { MagnifyingGlass } from '@phosphor-icons/react'
import type { OrderStatus, StockState } from '../../lib/types'

export function AdminPageHeader({
  eyebrow,
  title,
  description,
  actions,
  updated,
}: {
  eyebrow: string
  title: string
  description: string
  actions?: ReactNode
  updated?: string
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-2xl">
        <p className="mb-1 text-xs font-semibold uppercase tracking-[0.2em] text-accent">
          {eyebrow}
        </p>
        <h1 className="text-2xl font-semibold text-ink sm:text-[26px]">{title}</h1>
        <p className="mt-1 text-sm text-muted-ink">{description}</p>
        {updated && <p className="mt-0.5 text-xs text-muted-ink/80">Updated {updated}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

const STAT_TONE: Record<string, string> = {
  default: 'text-ink',
  accent: 'text-accent',
  success: 'text-success',
  danger: 'text-danger',
  amber: 'text-amber',
}

/** Stat card in the reference style: label, big value, optional badge below. */
export function AdminStat({
  label,
  value,
  tone = 'default',
  badge,
}: {
  label: string
  value: string | number
  tone?: 'default' | 'accent' | 'success' | 'danger' | 'amber'
  badge?: ReactNode
}) {
  return (
    <div className="rounded-xl border border-line-soft bg-card p-4 shadow-sm sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-medium text-muted-ink">{label}</p>
      </div>
      <p className={`mt-2 text-2xl font-semibold tracking-tight sm:text-[28px] ${STAT_TONE[tone]}`}>
        {value}
      </p>
      {badge && <div className="mt-2.5">{badge}</div>}
    </div>
  )
}

export function StatsRow({ children }: { children: ReactNode }) {
  return (
    <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4" aria-label="Summary">
      {children}
    </div>
  )
}

/** Small pill badge (delta, needs-restock, counts). */
export function Pill({
  children,
  tone = 'neutral',
}: {
  children: ReactNode
  tone?: 'neutral' | 'success' | 'danger' | 'amber' | 'accent'
}) {
  const tones = {
    neutral: 'bg-muted text-muted-ink',
    success: 'bg-success/10 text-success',
    danger: 'bg-danger/10 text-danger',
    amber: 'bg-amber-soft text-amber',
    accent: 'bg-accent-soft text-accent',
  }
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${tones[tone]}`}
    >
      {children}
    </span>
  )
}

const ORDER_STATUS_CLASS: Record<string, string> = {
  Pending: 'bg-accent-soft text-accent',
  Dispatched: 'bg-sidebar/10 text-sidebar',
  Delivered: 'bg-success/10 text-success',
  Cancelled: 'bg-danger/10 text-danger',
}

export function OrderStatusChip({ status }: { status: OrderStatus | string }) {
  return (
    <span
      className={`chip whitespace-nowrap ${ORDER_STATUS_CLASS[status] ?? 'bg-muted text-muted-ink'}`}
    >
      {status}
    </span>
  )
}

export function ProductStatusChip({ status }: { status: string }) {
  const active = status === 'Active'
  return (
    <span
      className={`chip whitespace-nowrap ${active ? 'bg-success/10 text-success' : 'bg-muted text-muted-ink'}`}
    >
      {status}
    </span>
  )
}

const STOCK_META: Record<StockState, { label: string; chip: string }> = {
  in: { label: 'In stock', chip: 'bg-success/10 text-success' },
  low: { label: 'Low stock', chip: 'bg-amber-soft text-amber' },
  out: { label: 'Out of stock', chip: 'bg-danger/10 text-danger' },
}

export function StockStateChip({ state }: { state: StockState }) {
  const meta = STOCK_META[state]
  return <span className={`chip whitespace-nowrap ${meta.chip}`}>{meta.label}</span>
}

export function FilterChips({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: string; label: string }[]
  value: string
  onChange: (value: string) => void
  label: string
}) {
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label={label}>
      {options.map((opt) => {
        const active = opt.value === value
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            aria-pressed={active}
            className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-semibold transition duration-200 ${
              active
                ? 'border-sidebar bg-sidebar text-white'
                : 'border-line-soft bg-card text-muted-ink hover:border-sidebar/40 hover:text-ink'
            }`}
          >
            {opt.label}
          </button>
        )
      })}
    </div>
  )
}

export function SearchInput({
  value,
  onChange,
  label,
  placeholder,
}: {
  value: string
  onChange: (v: string) => void
  label: string
  placeholder: string
}) {
  return (
    <label className="relative block w-full sm:w-72">
      <span className="sr-only">{label}</span>
      <MagnifyingGlass
        size={16}
        className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-ink"
        aria-hidden="true"
      />
      <input
        type="search"
        className="input !py-2.5 pl-10 text-sm"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  )
}

export function TableSkeleton({ rows = 6, cols = 6 }: { rows?: number; cols?: number }) {
  return (
    <div className="space-y-3" aria-hidden="true">
      {Array.from({ length: rows }).map((_, r) => (
        <div
          key={r}
          className="flex items-center gap-4 rounded-xl border border-line-soft bg-card px-4 py-3.5"
        >
          {Array.from({ length: cols }).map((_, c) => (
            <div
              key={c}
              className={`h-3.5 animate-pulse rounded bg-muted ${c === 0 ? 'w-40' : 'flex-1'}`}
            />
          ))}
        </div>
      ))}
    </div>
  )
}

export function LiveMessage({ message }: { message: string }) {
  return (
    <p role="status" aria-live="polite" className="min-h-5 text-sm font-medium text-success">
      {message}
    </p>
  )
}

export function ConfirmHint({ children }: { children: ReactNode }) {
  return <p className="text-sm text-muted-ink">{children}</p>
}

/** Server-side paging controls: range summary + previous/next (no layout jump). */
export function Pagination({
  page,
  totalPages,
  total,
  pageSize,
  onChange,
}: {
  page: number
  totalPages: number
  total: number
  pageSize: number
  onChange: (page: number) => void
}) {
  if (totalPages <= 1) return null
  const from = (page - 1) * pageSize + 1
  const to = Math.min(total, page * pageSize)
  const btn =
    'cursor-pointer rounded-lg border border-line-soft bg-card px-3.5 py-2 text-xs font-semibold text-ink transition duration-200 hover:border-sidebar/40 hover:text-sidebar disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-line-soft disabled:hover:text-ink'

  return (
    <nav
      className="mt-4 flex flex-wrap items-center justify-between gap-3"
      aria-label="Pagination"
    >
      <p className="text-xs tabular-nums text-muted-ink">
        Showing {from}–{to} of {total}
      </p>
      <div className="flex items-center gap-2">
        <button type="button" className={btn} disabled={page <= 1} onClick={() => onChange(page - 1)}>
          Previous
        </button>
        <span className="px-1 text-xs tabular-nums text-muted-ink">
          Page {page} of {totalPages}
        </span>
        <button
          type="button"
          className={btn}
          disabled={page >= totalPages}
          onClick={() => onChange(page + 1)}
        >
          Next
        </button>
      </div>
    </nav>
  )
}
