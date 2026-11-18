import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { getSettings } from '../lib/api'
import type { Settings } from '../lib/types'

/**
 * Shipping rules live in the `settings` table (free_shipping_threshold,
 * flat_shipping_fee). Fallbacks below mirror the seeded values and only apply
 * when the settings API cannot be reached (API_INTEGRATION_MAP.md F6) —
 * product prices and stock are never hardcoded anywhere in this frontend.
 */
const FALLBACK_FLAT_FEE = 99
const FALLBACK_FREE_THRESHOLD = 999

interface SettingsContextValue {
  settings: Settings | null
  loading: boolean
  flatShippingFee: number
  freeShippingThreshold: number
}

const SettingsContext = createContext<SettingsContextValue | null>(null)

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    getSettings()
      .then((data) => {
        if (!cancelled) setSettings(data)
      })
      .catch(() => {
        /* tolerated: fallbacks below are used (F6) */
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const flatShippingFee = Number(settings?.flat_shipping_fee ?? FALLBACK_FLAT_FEE)
  const freeShippingThreshold = Number(
    settings?.free_shipping_threshold ?? FALLBACK_FREE_THRESHOLD,
  )

  return (
    <SettingsContext.Provider
      value={{ settings, loading, flatShippingFee, freeShippingThreshold }}
    >
      {children}
    </SettingsContext.Provider>
  )
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext)
  if (!ctx) throw new Error('useSettings must be used within SettingsProvider')
  return ctx
}
