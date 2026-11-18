import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { getCategories, getProducts } from '../lib/api'
import type { Category, Product } from '../lib/types'

interface CatalogContextValue {
  products: Product[]
  categories: Category[]
  loading: boolean
  error: string | null
  refresh: () => Promise<void>
  byId: (id: string) => Product | undefined
}

const CatalogContext = createContext<CatalogContextValue | null>(null)

export function CatalogProvider({ children }: { children: ReactNode }) {
  const [products, setProducts] = useState<Product[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      const [productRows, categoryRows] = await Promise.all([
        getProducts(),
        getCategories().catch(() => [] as Category[]),
      ])
      setProducts(productRows.filter((p) => p.status === 'Active'))
      setCategories(categoryRows)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the shop')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const value = useMemo<CatalogContextValue>(
    () => ({
      products,
      categories,
      loading,
      error,
      refresh: load,
      byId: (id: string) => products.find((p) => p.id === id || p.slug === id),
    }),
    [products, categories, loading, error, load],
  )

  return <CatalogContext.Provider value={value}>{children}</CatalogContext.Provider>
}

export function useCatalog(): CatalogContextValue {
  const ctx = useContext(CatalogContext)
  if (!ctx) throw new Error('useCatalog must be used within CatalogProvider')
  return ctx
}
