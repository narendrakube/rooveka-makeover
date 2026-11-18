import type { ReactNode } from 'react'

const REDEMPTION_TONE: Record<string, string> = {
  qualified: 'bg-accent-soft text-accent',
  pending_choice: 'bg-amber-soft text-amber',
  pending_fulfillment: 'bg-sidebar/10 text-sidebar',
  fulfilled: 'bg-success/10 text-success',
  redeemed: 'bg-success/10 text-success',
  cancelled: 'bg-danger/10 text-danger',
  expired: 'bg-muted text-muted-ink',
}

const REDEMPTION_LABEL: Record<string, string> = {
  qualified: 'Qualified',
  pending_choice: 'Pending choice',
  pending_fulfillment: 'Pending fulfilment',
  fulfilled: 'Fulfilled',
  redeemed: 'Redeemed',
  cancelled: 'Cancelled',
  expired: 'Expired',
}

/** Status chip for reward redemptions (same chip style as the orders table). */
export function RedemptionStatusChip({ status }: { status: string }) {
  return (
    <span
      className={`chip whitespace-nowrap ${REDEMPTION_TONE[status] ?? 'bg-muted text-muted-ink'}`}
    >
      {REDEMPTION_LABEL[status] ?? status}
    </span>
  )
}

const CODE_TONE: Record<string, string> = {
  active: 'bg-success/10 text-success',
  generated: 'bg-amber-soft text-amber',
  redeemed: 'bg-sidebar/10 text-sidebar',
  inactive: 'bg-sidebar/10 text-sidebar',
  expired: 'bg-muted text-muted-ink',
  cancelled: 'bg-danger/10 text-danger',
}

const CODE_LABEL: Record<string, string> = {
  active: 'Active',
  generated: 'Generated',
  redeemed: 'Redeemed',
  inactive: 'Entered',
  expired: 'Expired',
  cancelled: 'Cancelled',
}

/** Status chip for product / gift-pool codes. */
export function CodeStatusChip({ status }: { status: string }) {
  return (
    <span className={`chip whitespace-nowrap ${CODE_TONE[status] ?? 'bg-muted text-muted-ink'}`}>
      {CODE_LABEL[status] ?? status}
    </span>
  )
}

/** Card section used by the rewards tabs (matches the admin card treatment). */
export function Panel({
  title,
  description,
  actions,
  children,
  className = '',
}: {
  title?: string
  description?: string
  actions?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={`rounded-xl border border-line-soft bg-card p-4 shadow-sm sm:p-5 ${className}`}>
      {(title || actions) && (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            {title && <h2 className="text-lg font-semibold text-ink">{title}</h2>}
            {description && <p className="mt-0.5 text-sm text-muted-ink">{description}</p>}
          </div>
          {actions}
        </div>
      )}
      {children}
    </section>
  )
}
