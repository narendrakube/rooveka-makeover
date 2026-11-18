import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Check, Gift, Minus, Plus, Truck } from '@phosphor-icons/react'
import { ProductMedia } from '../components/ProductMedia'
import { ErrorBanner, EmptyState, SectionHeading, ProductGridSkeleton } from '../components/ui'
import { useCart } from '../context/CartContext'
import { useCatalog } from '../context/CatalogContext'
import { useSettings } from '../context/SettingsContext'
import { formatINR } from '../lib/format'

export function ProductPage() {
  const { id } = useParams<{ id: string }>()
  const { byId, loading, error, refresh, products } = useCatalog()
  const { addItem } = useCart()
  const { freeShippingThreshold, flatShippingFee } = useSettings()

  const product = id ? byId(id) : undefined

  const defaultSize = useMemo(() => {
    if (!product || product.sizes.length === 0) return 0
    const popular = product.sizes.findIndex((s) => s.isPopular)
    return popular >= 0 ? popular : 0
  }, [product])

  const [sizeIndex, setSizeIndex] = useState(defaultSize)
  const [quantity, setQuantity] = useState(1)
  const [added, setAdded] = useState(false)

  useEffect(() => {
    setSizeIndex(defaultSize)
    setQuantity(1)
    setAdded(false)
  }, [defaultSize, id])

  useEffect(() => {
    if (!added) return
    const timer = window.setTimeout(() => setAdded(false), 1800)
    return () => window.clearTimeout(timer)
  }, [added])

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <ProductGridSkeleton count={4} />
      </div>
    )
  }

  if (error && !product) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        <ErrorBanner message={error} onRetry={() => void refresh()} />
      </div>
    )
  }

  if (!product) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        <EmptyState
          title="Product not found"
          description="This product may have been removed or renamed in the Rooveka store."
          action={
            <Link to="/shop" className="btn-primary">
              Back to shop
            </Link>
          }
        />
      </div>
    )
  }

  const size = product.sizes[sizeIndex]
  const outOfStock = product.stockQuantity <= 0
  const purchasable = product.sizes.length > 0 && !outOfStock
  const wasPrice =
    product.discountPrice != null && size && product.discountPrice > size.price
      ? product.discountPrice
      : null

  const related = products.filter((p) => p.id !== product.id).slice(0, 4)

  const handleAdd = () => {
    if (!purchasable || !size) return
    addItem(product, size, quantity)
    setAdded(true)
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <Link
        to="/shop"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-ink transition hover:text-accent cursor-pointer"
      >
        <ArrowLeft size={15} aria-hidden="true" /> All products
      </Link>

      <div className="mt-6 grid gap-10 lg:grid-cols-2">
        {/* Gallery */}
        <div className="space-y-4">
          <div className="card overflow-hidden">
            <ProductMedia
              images={product.images}
              name={product.name}
              bgTheme={product.bgTheme}
              imageTag={product.imageTag}
              className="aspect-square"
              variant="hero"
            />
          </div>
          {product.images.length > 1 && (
            <div className="grid grid-cols-5 gap-3">
              {product.images.slice(0, 5).map((src) => (
                <div key={src} className="card overflow-hidden">
                  <ProductMedia
                    images={[src]}
                    name={product.name}
                    bgTheme={product.bgTheme}
                    className="aspect-square"
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Details */}
        <div>
          {product.category && (
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-accent">
              {product.category}
            </p>
          )}
          <h1 className="mt-2 text-4xl text-primary sm:text-5xl">{product.name}</h1>
          {product.subtitle && <p className="mt-2 text-lg text-muted-ink">{product.subtitle}</p>}

          <div className="mt-5 flex flex-wrap items-baseline gap-3">
            <span className="font-display text-4xl font-semibold text-primary">
              {size ? formatINR(size.price) : 'Gift reward'}
            </span>
            {wasPrice && (
              <span className="text-lg text-muted-ink line-through">{formatINR(wasPrice)}</span>
            )}
            {product.cocoaPercentage != null && (
              <span className="chip bg-accent-soft text-accent">{product.cocoaPercentage}% cocoa</span>
            )}
          </div>

          {/* Stock */}
          <p className="mt-3 text-sm font-medium" aria-live="polite">
            {outOfStock ? (
              <span className="text-danger">Out of stock</span>
            ) : product.stockQuantity <= 5 ? (
              <span className="text-accent">Only {product.stockQuantity} left in stock</span>
            ) : (
              <span className="text-success">In stock ({product.stockQuantity} available)</span>
            )}
          </p>

          {/* Size selector */}
          {product.sizes.length > 0 && (
            <fieldset className="mt-6">
              <legend className="field-label">Size</legend>
              <div className="flex flex-wrap gap-3">
                {product.sizes.map((s, index) => {
                  const selected = index === sizeIndex
                  return (
                    <button
                      key={s.label}
                      type="button"
                      onClick={() => setSizeIndex(index)}
                      aria-pressed={selected}
                      className={`cursor-pointer rounded-lg border px-5 py-3 text-sm font-semibold transition duration-200 ${
                        selected
                          ? 'border-primary bg-primary text-primary-ink'
                          : 'border-line bg-card text-ink hover:border-primary/50'
                      }`}
                    >
                      {s.label}
                      <span
                        className={`ml-2 text-xs font-medium ${selected ? 'text-white/70' : 'text-muted-ink'}`}
                      >
                        {formatINR(s.price)}
                      </span>
                      {s.isPopular && (
                        <span
                          className={`chip ml-2 !px-2 !py-0.5 ${
                            selected ? 'bg-accent text-accent-ink' : 'bg-accent-soft text-accent'
                          }`}
                        >
                          Popular
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
            </fieldset>
          )}

          {/* Quantity + add to cart */}
          {product.sizes.length > 0 ? (
            <div className="mt-7 flex flex-wrap items-center gap-4">
              <div className="flex items-center rounded-lg border border-line bg-card">
                <button
                  type="button"
                  className="px-3 py-3 text-ink transition hover:bg-muted cursor-pointer disabled:opacity-40"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  disabled={quantity <= 1}
                  aria-label="Decrease quantity"
                >
                  <Minus size={16} aria-hidden="true" />
                </button>
                <span className="min-w-10 text-center text-sm font-semibold" aria-live="polite">
                  {quantity}
                </span>
                <button
                  type="button"
                  className="px-3 py-3 text-ink transition hover:bg-muted cursor-pointer disabled:opacity-40"
                  onClick={() => setQuantity((q) => Math.min(product.stockQuantity, q + 1))}
                  disabled={quantity >= product.stockQuantity}
                  aria-label="Increase quantity"
                >
                  <Plus size={16} aria-hidden="true" />
                </button>
              </div>

              <button
                type="button"
                onClick={handleAdd}
                disabled={!purchasable}
                className="btn-primary flex-1 sm:flex-none sm:px-10"
              >
                {added ? (
                  <>
                    <Check size={16} aria-hidden="true" /> Added to cart
                  </>
                ) : outOfStock ? (
                  'Out of stock'
                ) : (
                  <>
                    Add to cart · {size ? formatINR(size.price * quantity) : ''}
                  </>
                )}
              </button>
            </div>
          ) : (
            <div className="mt-7 rounded-xl border border-accent/30 bg-accent-soft p-5">
              <p className="flex items-center gap-2 font-semibold text-primary">
                <Gift size={18} className="text-accent" aria-hidden="true" /> A Rooveka gift, not
                sold individually
              </p>
              <p className="mt-1 text-sm text-muted-ink">
                This item is part of the rewards program. Enter your pack codes to unlock it for
                free.
              </p>
              <Link to="/rewards" className="btn-primary mt-4 !py-2.5">
                Open My Rewards
              </Link>
            </div>
          )}

          {/* Shipping note */}
          <p className="mt-5 flex items-center gap-2 text-sm text-muted-ink">
            <Truck size={16} className="text-accent" aria-hidden="true" />
            {flatShippingFee > 0
              ? `Shipping ₹${flatShippingFee} — free above ₹${freeShippingThreshold}`
              : 'Free shipping on this order'}
          </p>

          {/* Description */}
          {product.fullDescription && (
            <div className="mt-8 border-t border-line/60 pt-6">
              <h2 className="text-2xl text-primary">About this bar</h2>
              <p className="mt-3 whitespace-pre-line leading-relaxed text-muted-ink">
                {product.fullDescription}
              </p>
            </div>
          )}

          {(product.ingredients.length > 0 || product.tastingNotes.length > 0) && (
            <div className="mt-6 grid gap-6 sm:grid-cols-2">
              {product.ingredients.length > 0 && (
                <div>
                  <h3 className="text-lg text-primary">Ingredients</h3>
                  <ul className="mt-2 space-y-1 text-sm text-muted-ink">
                    {product.ingredients.map((ingredient) => (
                      <li key={ingredient}>{ingredient}</li>
                    ))}
                  </ul>
                </div>
              )}
              {product.tastingNotes.length > 0 && (
                <div>
                  <h3 className="text-lg text-primary">Tasting notes</h3>
                  <ul className="mt-2 space-y-1 text-sm text-muted-ink">
                    {product.tastingNotes.map((note) => (
                      <li key={note}>{note}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {product.tags.length > 0 && (
            <div className="mt-6 flex flex-wrap gap-2">
              {product.tags.map((tag) => (
                <span key={tag} className="chip border border-line bg-surface text-muted-ink">
                  {tag}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Related */}
      {related.length > 0 && (
        <section className="mt-20">
          <SectionHeading eyebrow="You may also like" title="More from the batch" />
          <div className="mt-6 grid grid-cols-2 gap-6 lg:grid-cols-4">
            {related.map((p) => (
              <Link
                key={p.id}
                to={`/product/${p.slug || p.id}`}
                className="group card overflow-hidden transition duration-200 hover:-translate-y-0.5 hover:shadow-lg cursor-pointer"
              >
                <ProductMedia
                  images={p.images}
                  name={p.name}
                  bgTheme={p.bgTheme}
                  imageTag={p.imageTag}
                />
                <div className="p-4">
                  <h3 className="text-lg text-primary">{p.name}</h3>
                  <p className="mt-1 text-sm font-semibold text-ink">
                    {p.sizes.length > 0
                      ? `From ${formatINR(Math.min(...p.sizes.map((s) => s.price)))}`
                      : 'Gift reward'}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
