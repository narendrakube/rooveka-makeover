import { useRef, useState, type KeyboardEvent } from 'react'
import { ChartBar, Gift, Stack, Ticket, Trophy } from '@phosphor-icons/react'
import { AdminPageHeader } from '../../components/admin/ui'
import { CodesTab } from './rewards/CodesTab'
import { GiftPoolTab } from './rewards/GiftPoolTab'
import { OverviewTab } from './rewards/OverviewTab'
import { ProgramsTab } from './rewards/ProgramsTab'
import { RedemptionsTab } from './rewards/RedemptionsTab'

type TabId = 'programs' | 'codes' | 'redemptions' | 'giftpool' | 'overview'

const TABS: { id: TabId; label: string; icon: typeof Trophy }[] = [
  { id: 'programs', label: 'Reward programs', icon: Trophy },
  { id: 'codes', label: 'Coupon codes', icon: Ticket },
  { id: 'redemptions', label: 'Redemptions', icon: Gift },
  { id: 'giftpool', label: 'Gift pool', icon: Stack },
  { id: 'overview', label: 'Dashboard', icon: ChartBar },
]

export function AdminRewardsPage() {
  const [active, setActive] = useState<TabId>('programs')
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({})

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = TABS.findIndex((tab) => tab.id === active)
    if (index < 0) return
    let next = index
    if (event.key === 'ArrowRight') next = (index + 1) % TABS.length
    else if (event.key === 'ArrowLeft') next = (index - 1 + TABS.length) % TABS.length
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = TABS.length - 1
    else return

    event.preventDefault()
    const target = TABS[next]
    setActive(target.id)
    tabRefs.current[target.id]?.focus()
  }

  return (
    <div>
      <AdminPageHeader
        eyebrow="Loyalty"
        title="Rewards"
        description="Reward programs, printed codes, gift pool and every redemption in one place — search, filter and act without leaving the dashboard."
      />

      <div className="mt-5 border-b border-line-soft" onKeyDown={onKeyDown}>
        <div
          role="tablist"
          aria-label="Rewards sections"
          className="-mb-px flex gap-1 overflow-x-auto"
        >
          {TABS.map((tab) => {
            const selected = tab.id === active
            const Icon = tab.icon
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[tab.id] = el
                }}
                type="button"
                role="tab"
                id={`rewards-tab-${tab.id}`}
                aria-selected={selected}
                aria-controls={`rewards-panel-${tab.id}`}
                tabIndex={selected ? 0 : -1}
                onClick={() => setActive(tab.id)}
                className={`flex shrink-0 cursor-pointer items-center gap-2 border-b-2 px-3.5 py-2.5 text-xs font-semibold uppercase tracking-wider transition duration-200 ${
                  selected
                    ? 'border-accent bg-accent-soft/70 text-accent'
                    : 'border-transparent text-muted-ink hover:text-ink'
                }`}
              >
                <Icon size={15} aria-hidden="true" />
                {tab.label}
              </button>
            )
          })}
        </div>
      </div>

      <div
        role="tabpanel"
        id={`rewards-panel-${active}`}
        aria-labelledby={`rewards-tab-${active}`}
        tabIndex={0}
        className="mt-6 outline-none"
      >
        {active === 'programs' && <ProgramsTab />}
        {active === 'codes' && <CodesTab />}
        {active === 'redemptions' && <RedemptionsTab />}
        {active === 'giftpool' && <GiftPoolTab />}
        {active === 'overview' && <OverviewTab />}
      </div>
    </div>
  )
}
