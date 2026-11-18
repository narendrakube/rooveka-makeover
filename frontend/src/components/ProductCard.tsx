import { Link } from 'react-router-dom'
import { CaretRight } from '@phosphor-icons/react'
import { ProductMedia } from './ProductMedia'
import { formatINR } from '../lib/format'
import type { Product } from '../lib/types'

function priceLabel(product: Product): string {
  if (product.sizes.length === 0) return 'Gift reward'
  const min = Math.min(...product.sizes.map((s) => s.price))
  const max = Math.max(...product.sizes.map((s) => s.price))
  return min === max ? formatINR(min) : `${formatINR(min)} – ${formatINR(max)}`
}

export function ProductCard({ product }: { product: Product }) {
  const outOfStock = product.stockQuantity <= 0
  const lowStock = !outOfStock && product.stockQuantity <= 5

  return (
    <Link
      to={`/product/${product.slug || product.id}`}
      className="group card flex flex-col overflow-hidden transition duration-200 hover:-translate-y-0.5 hover:shadow-lg cursor-pointer"
      aria-label={`View ${product.name}`}
    >
      <div className="relative">
        <ProductMedia
          images={product.images}
          name={product.name}
          bgTheme={product.bgTheme}
          imageTag={product.imageTag}
        />
        {product.cocoaPercentage != null && (
          <span className="chip absolute left-3 top-3 bg-primary/90 text-primary-ink backdrop-blur">
            {product.cocoaPercentage}% cocoa
          </span>
        )}
        {outOfStock && (
          <span className="chip absolute right-3 top-3 bg-danger text-white">Sold out</span>
        )}
        {!outOfStock && lowStock && (
          <span className="chip absolute right-3 top-3 bg-accent text-accent-ink">
            Only {product.stockQuantity} left
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-1 p-5">
        {product.category && (
          <span className="text-xs font-semibold uppercase tracking-widest text-accent">
            {product.category}
          </span>
        )}
        <h3 className="text-xl text-primary">{product.name}</h3>
        {product.subtitle && (
          <p className="line-clamp-2 text-sm text-muted-ink">{product.subtitle}</p>
        )}
        <div className="mt-auto flex items-center justify-between pt-4">
          <span className="font-semibold text-ink">{priceLabel(product)}</span>
          <span className="flex items-center gap-1 text-sm font-semibold text-accent transition group-hover:gap-2">
            View <CaretRight size={14} aria-hidden="true" />
          </span>
        </div>
      </div>
    </Link>
  )
}
