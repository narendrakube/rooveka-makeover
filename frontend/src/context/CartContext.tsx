import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { CartItem, Product, ProductSize } from '../lib/types'
import { cartItemKey } from '../lib/format'

const STORAGE_KEY = 'rooveka.cart.v1'

interface CartContextValue {
  items: CartItem[]
  count: number
  subtotal: number
  addItem: (product: Product, size: ProductSize, quantity?: number) => void
  addGiftItem: (productId: string, name: string) => void
  setQuantity: (productId: string, sizeLabel: string, quantity: number) => void
  removeItem: (productId: string, sizeLabel: string) => void
  clearCart: () => void
}

const CartContext = createContext<CartContextValue | null>(null)

function loadStoredCart(): CartItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as CartItem[]) : []
  } catch {
    return []
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>(loadStoredCart)

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
  }, [items])

  const value = useMemo<CartContextValue>(() => {
    const addItem = (product: Product, size: ProductSize, quantity = 1) => {
      setItems((prev) => {
        const key = cartItemKey(product.id, size.label)
        const existing = prev.find((i) => cartItemKey(i.productId, i.sizeLabel) === key)
        const maxStock = Math.max(product.stockQuantity, 0)
        if (maxStock <= 0) return prev

        if (existing) {
          return prev.map((i) =>
            key === cartItemKey(i.productId, i.sizeLabel)
              ? { ...i, quantity: Math.min(existing.quantity + quantity, maxStock) }
              : i,
          )
        }
        return [
          ...prev,
          {
            productId: product.id,
            name: product.name,
            sizeLabel: size.label,
            price: size.price,
            quantity: Math.min(quantity, maxStock),
            imageTag: product.imageTag,
            images: product.images,
            maxStock,
          },
        ]
      })
    }

    const addGiftItem = (productId: string, name: string) => {
      setItems((prev) => {
        const key = cartItemKey(productId, 'Reward Gift')
        if (prev.some((i) => cartItemKey(i.productId, i.sizeLabel) === key)) return prev
        return [
          ...prev,
          {
            productId,
            name,
            sizeLabel: 'Reward Gift',
            price: 0,
            quantity: 1,
            imageTag: null,
            images: [],
            maxStock: 99,
          },
        ]
      })
    }

    const setQuantity = (productId: string, sizeLabel: string, quantity: number) => {
      const key = cartItemKey(productId, sizeLabel)
      setItems((prev) =>
        prev
          .map((i) =>
            cartItemKey(i.productId, i.sizeLabel) === key
              ? {
                  ...i,
                  quantity: Math.max(0, Math.min(quantity, i.maxStock || i.quantity)),
                }
              : i,
          )
          .filter((i) => i.quantity > 0),
      )
    }

    const removeItem = (productId: string, sizeLabel: string) => {
      const key = cartItemKey(productId, sizeLabel)
      setItems((prev) => prev.filter((i) => cartItemKey(i.productId, i.sizeLabel) !== key))
    }

    return {
      items,
      count: items.reduce((sum, i) => sum + i.quantity, 0),
      subtotal: items.reduce((sum, i) => sum + i.price * i.quantity, 0),
      addItem,
      addGiftItem,
      setQuantity,
      removeItem,
      clearCart: () => setItems([]),
    }
  }, [items])

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext)
  if (!ctx) throw new Error('useCart must be used within CartProvider')
  return ctx
}
