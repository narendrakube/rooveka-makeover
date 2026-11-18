import { useMemo, useState } from 'react'
import { FunnelSimple } from '@phosphor-icons/react'
import { ProductCard } from '../components/ProductCard'
import { EmptyState, ErrorBanner, ProductGridSkeleton, SectionHeading } from '../components/ui'
import { useCatalog } from '../context/CatalogContext'

export function ShopPage() {
  const { products, categories, loading, error, refresh } = useCatalog()
  const [activeCategory, setActiveCategory] = useState<string>('All')

  const filtered = useMemo(() => {
    if (activeCategory === 'All') return products
    return products.filter((p) => p.category === activeCategory)
  }, [products, activeCategory])

  const filterOptions = useMemo(() => {
    const names = new Set<string>(categories.map((c) => c.name))
    for (const p of products) if (p.category) names.add(p.category)
    return ['All', ...names]
  }, [products, categories])

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <SectionHeading
        eyebrow="Shop"
        title="Every bar, brownie bite and brew"
        subtitle="Live catalogue — what you see here is exactly what the Rooveka store has in stock."
      />

      <div className="mt-8 flex flex-wrap items-center gap-2" role="group" aria-label="Filter by category">
        <span className="flex items-center gap-1.5 pr-1 text-sm font-medium text-muted-ink">
          <FunnelSimple size={16} aria-hidden="true" /> Category
        </span>
        {filterOptions.map((option) => {
          const isActive = activeCategory === option
          return (
            <button
              key={option}
              type="button"
              onClick={() => setActiveCategory(option)}
              aria-pressed={isActive}
              className={`cursor-pointer rounded-full border px-4 py-1.5 text-sm font-medium transition duration-200 ${
                isActive
                  ? 'border-primary bg-primary text-primary-ink'
                  : 'border-line bg-card text-ink hover:border-primary/40 hover:bg-muted/60'
              }`}
            >
              {option}
            </button>
          )
        })}
      </div>

      <div className="mt-8">
        {error && <ErrorBanner message={error} onRetry={() => void refresh()} />}
        {loading && <ProductGridSkeleton count={8} />}

        {!loading && !error && filtered.length === 0 && (
          <EmptyState
            title="Nothing in this category yet"
            description="Try another category — the store team is always adding fresh batches."
          />
        )}

        {!loading && !error && filtered.length > 0 && (
          <>
            <p className="mb-4 text-sm text-muted-ink" aria-live="polite">
              {filtered.length} product{filtered.length === 1 ? '' : 's'}
            </p>
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {filtered.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
