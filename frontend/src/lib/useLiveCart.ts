import { useMemo } from 'react'
import { useCart } from '../context/CartContext'
import { useCatalog } from '../context/CatalogContext'
import type { CartItem } from './types'

/**
 * Cart state with prices and stock resolved against the live catalogue.
 *
 * localStorage only remembers *what* is in the cart; the numbers always come
 * from the current catalog so checkout submits exactly what the server will
 * recompute (F5) — no stale-price 409s, no stale stock claims.
 */
export function useLiveCart() {
  const cart = useCart()
  const { byId } = useCatalog()

  const items = useMemo<CartItem[]>(
    () =>
      cart.items.map((item) => {
        const product = byId(item.productId)
        if (!product) return item
        const size = product.sizes.find((s) => s.label === item.sizeLabel)
        if (!size) return item // size-less reward gift keeps its stored ₹0 price
        return {
          ...item,
          price: size.price,
          maxStock: Math.max(product.stockQuantity, 0),
        }
      }),
    [cart.items, byId],
  )

  const subtotal = useMemo(
    () => items.reduce((sum, i) => sum + i.price * i.quantity, 0),
    [items],
  )

  return { ...cart, items, subtotal }
}
