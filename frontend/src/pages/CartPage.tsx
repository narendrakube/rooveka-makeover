import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Minus, Plus, ShoppingBag, Trash } from '@phosphor-icons/react'
import { ProductMedia } from '../components/ProductMedia'
import { EmptyState } from '../components/ui'
import { useLiveCart } from '../lib/useLiveCart'
import { useSettings } from '../context/SettingsContext'
import { formatINR } from '../lib/format'

export function CartPage() {
  const { items, subtotal, setQuantity, removeItem, count } = useLiveCart()
  const { flatShippingFee, freeShippingThreshold, loading: settingsLoading } = useSettings()
  const navigate = useNavigate()

  const shipping =
    subtotal === 0 || subtotal >= freeShippingThreshold ? 0 : flatShippingFee
  const total = subtotal + shipping
  const amountToFreeShipping = Math.max(0, freeShippingThreshold - subtotal)

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        <EmptyState
          icon={<ShoppingBag size={44} aria-hidden="true" />}
          title="Your cart is empty"
          description="Fresh batches are waiting — browse the shop and pick your favourites."
          action={
            <Link to="/shop" className="btn-primary">
              Browse the shop <ArrowRight size={16} aria-hidden="true" />
            </Link>
          }
        />
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <h1 className="text-4xl text-primary">Your cart</h1>
      <p className="mt-2 text-muted-ink">
        {count} item{count === 1 ? '' : 's'}
      </p>

      <div className="mt-8 grid gap-10 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {items.map((item) => {
            const stock = item.maxStock
            const key = `${item.productId}::${item.sizeLabel}`
            const overStock = item.quantity > stock

            return (
              <div key={key} className="card flex gap-4 p-4 sm:gap-6 sm:p-5">
                <Link
                  to={`/product/${item.productId}`}
                  className="w-24 shrink-0 overflow-hidden rounded-lg sm:w-28 cursor-pointer"
                  aria-label={`View ${item.name}`}
                >
                  <ProductMedia
                    images={item.images}
                    name={item.name}
                    imageTag={item.imageTag}
                    className="aspect-square"
                  />
                </Link>

                <div className="flex flex-1 flex-col">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <Link
                        to={`/product/${item.productId}`}
                        className="font-display text-xl font-semibold text-primary cursor-pointer hover:text-accent"
                      >
                        {item.name}
                      </Link>
                      <p className="mt-0.5 text-sm text-muted-ink">{item.sizeLabel}</p>
                      <p className="mt-1 text-sm font-medium text-ink">
                        {item.price === 0 ? 'Free gift' : formatINR(item.price)} each
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeItem(item.productId, item.sizeLabel)}
                      className="rounded-lg p-2 text-muted-ink transition hover:bg-danger/10 hover:text-danger cursor-pointer"
                      aria-label={`Remove ${item.name} from cart`}
                    >
                      <Trash size={18} aria-hidden="true" />
                    </button>
                  </div>

                  <div className="mt-auto flex items-center justify-between pt-3">
                    <div className="flex items-center rounded-lg border border-line bg-surface">
                      <button
                        type="button"
                        className="px-3 py-2 transition hover:bg-muted cursor-pointer disabled:opacity-40"
                        onClick={() => setQuantity(item.productId, item.sizeLabel, item.quantity - 1)}
                        disabled={item.quantity <= 1}
                        aria-label={`Decrease quantity of ${item.name}`}
                      >
                        <Minus size={14} aria-hidden="true" />
                      </button>
                      <span className="min-w-8 text-center text-sm font-semibold">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        className="px-3 py-2 transition hover:bg-muted cursor-pointer disabled:opacity-40"
                        onClick={() => setQuantity(item.productId, item.sizeLabel, item.quantity + 1)}
                        disabled={item.quantity >= stock}
                        aria-label={`Increase quantity of ${item.name}`}
                      >
                        <Plus size={14} aria-hidden="true" />
                      </button>
                    </div>
                    <span className="font-semibold text-ink">
                      {item.price === 0 ? 'Free' : formatINR(item.price * item.quantity)}
                    </span>
                  </div>

                  {overStock && (
                    <p className="mt-2 text-sm font-medium text-danger" role="alert">
                      Only {stock} left — quantity adjusted to available stock.
                    </p>
                  )}
                  {stock <= 5 && !overStock && (
                    <p className="mt-2 text-sm text-accent">Only {stock} left in stock</p>
                  )}
                </div>
              </div>
            )
          })}
        </div>

        {/* Summary */}
        <aside className="lg:col-span-1">
          <div className="card sticky top-24 p-6">
            <h2 className="text-2xl text-primary">Order summary</h2>
            <dl className="mt-5 space-y-3 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted-ink">Subtotal</dt>
                <dd className="font-semibold text-ink">{formatINR(subtotal)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-ink">Shipping</dt>
                <dd className="font-semibold text-ink">
                  {settingsLoading ? '—' : shipping === 0 ? 'Free' : formatINR(shipping)}
                </dd>
              </div>
              <div className="flex justify-between border-t border-line/60 pt-3 text-base">
                <dt className="font-semibold text-ink">Total</dt>
                <dd className="font-bold text-primary">
                  {formatINR(total)}
                </dd>
              </div>
            </dl>

            {amountToFreeShipping > 0 && !settingsLoading && (
              <p className="mt-4 rounded-lg bg-accent-soft p-3 text-sm text-primary">
                Add {formatINR(amountToFreeShipping)} more for free shipping.
              </p>
            )}

            <button
              type="button"
              onClick={() => navigate('/checkout')}
              className="btn-primary mt-6 w-full"
            >
              Checkout <ArrowRight size={16} aria-hidden="true" />
            </button>
            <Link
              to="/shop"
              className="btn-ghost mt-2 w-full text-muted-ink"
              aria-label="Continue shopping"
            >
              Continue shopping
            </Link>
          </div>
        </aside>
      </div>
    </div>
  )
}
