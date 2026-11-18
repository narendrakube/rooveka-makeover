import type {
  AdminImage,
  AdminRedemptionsResponse,
  AuthResponse,
  Category,
  CreateOrderPayload,
  CustomersResponse,
  GiftPoolResponse,
  InventoryResponse,
  Order,
  OrderStatus,
  PriceHistoryEntry,
  PricesResponse,
  Product,
  ProductCodesResponse,
  RedeemHistoryResponse,
  RedeemResponse,
  RewardProgram,
  RewardProgramsResponse,
  RewardsStatsResponse,
  Settings,
} from './types'

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '')

const TOKEN_KEY = 'rooveka.token'
const USER_KEY = 'rooveka.user'

export class ApiError extends Error {
  status: number
  fields?: Record<string, string>

  constructor(status: number, message: string, fields?: Record<string, string>) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.fields = fields
  }
}

/* ── Auth storage (existing contract: token = user id string) ─────────────── */

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY)
}

export function getStoredUser<T>(): T | null {
  const raw = localStorage.getItem(USER_KEY)
  if (!raw) return null
  try {
    return JSON.parse(raw) as T
  } catch {
    return null
  }
}

export function storeAuth(token: string, user: unknown): void {
  localStorage.setItem(TOKEN_KEY, token)
  localStorage.setItem(USER_KEY, JSON.stringify(user))
}

export function clearAuth(): void {
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(USER_KEY)
}

/* ── Core request ─────────────────────────────────────────────────────────── */

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  auth?: boolean
  query?: Record<string, string | number | undefined>
  formData?: FormData
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, auth = false, query, formData } = options

  let url = `${API_BASE}${path}`
  if (query) {
    const params = new URLSearchParams()
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== '') params.set(key, String(value))
    }
    const qs = params.toString()
    if (qs) url += `?${qs}`
  }

  const headers: Record<string, string> = {}
  if (auth) {
    const token = getToken()
    if (token) headers.Authorization = `Bearer ${token}`
  }
  if (body !== undefined) headers['Content-Type'] = 'application/json'

  const res = await fetch(url, {
    method,
    headers,
    body: formData ?? (body !== undefined ? JSON.stringify(body) : undefined),
  })

  if (!res.ok) {
    let message = `Request failed (${res.status})`
    let fields: Record<string, string> | undefined
    try {
      const data = (await res.json()) as Record<string, unknown>
      if (typeof data.error === 'string') message = data.error
      else if (typeof data.message === 'string') message = data.message
      if (data.fields && typeof data.fields === 'object') {
        fields = data.fields as Record<string, string>
      }
    } catch {
      /* non-JSON error body */
    }
    throw new ApiError(res.status, message, fields)
  }

  return (await res.json()) as T
}

/**
 * Product images come back as absolute URLs pinned to the API origin
 * (API_INTEGRATION_MAP.md F3). Rebase them onto the configured API origin so
 * the dev proxy and any production host both work.
 */
export function imageUrl(src: string): string {
  if (!src) return src
  if (src.startsWith('http://') || src.startsWith('https://')) {
    try {
      const parsed = new URL(src)
      return `${API_BASE}${parsed.pathname}${parsed.search}`
    } catch {
      return src
    }
  }
  return src
}

/* ── Catalog ──────────────────────────────────────────────────────────────── */

export const getProducts = () => request<Product[]>('/api/products.php')
export const getCategories = () => request<Category[]>('/api/categories.php')

export async function getSettings(): Promise<Settings> {
  return request<Settings>('/api/settings.php')
}

/* ── Auth ─────────────────────────────────────────────────────────────────── */

export const login = (email: string, password: string) =>
  request<AuthResponse>('/api/auth/login.php', { method: 'POST', body: { email, password } })

export const register = (name: string, email: string, password: string, phone?: string) =>
  request<AuthResponse>('/api/auth/register.php', {
    method: 'POST',
    body: { name, email, password, phone },
  })

/* ── Orders ───────────────────────────────────────────────────────────────── */

export const createOrder = (payload: CreateOrderPayload) =>
  request<{ success: boolean; message: string; orderId: string }>('/api/orders.php', {
    method: 'POST',
    body: payload,
  })

export const lookupOrder = (orderId: string, email: string) =>
  request<Order>('/api/orders.php', { query: { orderId, email } })

/* ── Admin ────────────────────────────────────────────────────────────────── */

export const getAdminProducts = () =>
  request<Product[]>('/api/products.php', { auth: true, query: { admin: 1 } })

export const updateProductStatus = (id: string, status: 'Active' | 'Inactive') =>
  request<{ success: boolean; id: string; status: string }>('/api/products.php', {
    method: 'PUT',
    auth: true,
    body: { id, status },
  })

export const updateProductFields = (body: Record<string, unknown>) =>
  request<{ success: boolean; id: string }>('/api/products.php', {
    method: 'PUT',
    auth: true,
    body: { action: 'update', ...body },
  })

export const setSizePrice = (id: string, sizeLabel: string, price: number) =>
  request<{ success: boolean; oldPrice: number; newPrice: number; message: string }>(
    '/api/products.php',
    { method: 'PUT', auth: true, body: { id, sizeLabel, price } },
  )

export const createProduct = (form: FormData) =>
  request<{ success: boolean; productId: string; message: string }>(
    '/api/admin/products/create.php',
    { method: 'POST', auth: true, formData: form },
  )

export const updateProductImages = (form: FormData) =>
  request<{
    success: boolean
    productId: string
    added: number
    removed: number
    images: AdminImage[]
    message: string
  }>('/api/admin/products/update.php', { method: 'POST', auth: true, formData: form }).then(
    (res) => ({
      ...res,
      // update.php reports `imageUrl`; normalize to the shared AdminImage shape
      images: (res.images ?? []).map((img: AdminImage & { imageUrl?: string }) => ({
        id: img.id,
        url: img.url ?? img.imageUrl ?? '',
        isPrimary: img.isPrimary,
      })),
    }),
  )

export const deleteProduct = (id: string) =>
  request<{ success: boolean; deleted: number; id: string }>('/api/products.php', {
    method: 'DELETE',
    auth: true,
    body: { id },
  })

export const deleteInactiveProducts = () =>
  request<{ success: boolean; deleted: number }>('/api/products.php', {
    method: 'DELETE',
    auth: true,
    body: { inactiveOnly: true },
  })

export const getInventory = () =>
  request<InventoryResponse>('/api/admin/inventory.php', { auth: true })

export const setInventoryStock = (
  itemId: string,
  itemType: 'product' | 'gift',
  stockQty: number,
  lowStockThreshold?: number,
) =>
  request<{ success: boolean; item: { stockQty: number; lowStockThreshold: number } }>(
    '/api/admin/inventory.php',
    { method: 'POST', auth: true, body: { itemId, itemType, stockQty, lowStockThreshold } },
  )

export const getPrices = () =>
  request<PricesResponse>('/api/admin/prices.php', { auth: true })

export const bulkUpdatePrices = (payload: {
  mode: 'percent' | 'absolute'
  value: number
  productIds?: string[]
}) =>
  request<{ success: boolean; updated: number; changes: unknown[]; message: string }>(
    '/api/admin/prices.php',
    { method: 'POST', auth: true, body: payload },
  )

export const getPriceHistory = (): Promise<PriceHistoryEntry[]> =>
  getPrices().then((r) => r.history)

export const getAdminOrders = () => request<Order[]>('/api/orders.php', { auth: true })

export const updateOrderStatus = (orderId: string, status: OrderStatus) =>
  request<{ success: boolean; message: string }>('/api/orders.php', {
    method: 'PATCH',
    auth: true,
    body: { orderId, status },
  })

/* ── Rewards (customer) ───────────────────────────────────────────────────── */

export const getRewardPrograms = () =>
  request<{ programs: RewardProgram[] }>('/api/customer/programs.php', { auth: true })

export const submitRewardCodes = (productId: string, codes: string[]) =>
  request<RedeemResponse>('/api/customer/redeem.php', {
    method: 'POST',
    auth: true,
    body: { productId, codes },
  })

export const getMyRedemptions = (page = 1, limit = 20) =>
  request<RedeemHistoryResponse>('/api/customer/redeem.php', {
    auth: true,
    query: { page, limit },
  })

export const chooseFulfillment = (
  redemptionId: number,
  fulfillmentType: 'delivery' | 'shop_collection',
  shippingAddress?: string,
) =>
  request<{
    success: boolean
    message: string
    fulfillmentType: string
    status: string
    shopVerificationCode?: string
    instructions?: string
    shippingAddress?: string
    shippingStatus?: string
  }>('/api/customer/fulfillment.php', {
    method: 'POST',
    auth: true,
    body: { redemptionId, fulfillmentType, shippingAddress },
  })

/* ── Admin: customers ─────────────────────────────────────────────────────── */

export const getAdminCustomers = (params: {
  page?: number
  limit?: number
  search?: string
  status?: string
  sort?: string
} = {}) =>
  request<CustomersResponse>('/api/admin/customers.php', { auth: true, query: params })

export const setCustomerStatus = (id: number, isActive: boolean) =>
  request<{ success: boolean; id: number; isActive: boolean; message: string }>(
    '/api/admin/customers.php',
    { method: 'PATCH', auth: true, body: { id, isActive } },
  )

/* ── Admin: rewards ───────────────────────────────────────────────────────── */

export const getAdminRewardPrograms = (params: {
  page?: number
  limit?: number
  search?: string
  status?: string
} = {}) =>
  request<RewardProgramsResponse>('/api/admin/rewards/programs.php', {
    auth: true,
    query: params,
  })

export const createRewardProgram = (body: Record<string, unknown>) =>
  request<{ success: boolean; id: number }>('/api/admin/rewards/programs.php', {
    method: 'POST',
    auth: true,
    body,
  })

export const updateRewardProgram = (body: Record<string, unknown>) =>
  request<{ success: boolean }>('/api/admin/rewards/programs.php', {
    method: 'PUT',
    auth: true,
    body,
  })

export const deleteRewardProgram = (id: number) =>
  request<{ success: boolean }>('/api/admin/rewards/programs.php', {
    method: 'DELETE',
    auth: true,
    body: { id },
  })

export const getAdminProductCodes = (params: {
  page?: number
  limit?: number
  search?: string
  productId?: string
  batchLabel?: string
  status?: string
} = {}) =>
  request<ProductCodesResponse>('/api/admin/codes/generate.php', { auth: true, query: params })

export const generateProductCodes = (body: {
  productId: string
  quantity: number
  batchLabel?: string
  status?: string
  expiresAt?: string
}) =>
  request<{ success: boolean; generated: number; batchLabel: string; codes: unknown[] }>(
    '/api/admin/codes/generate.php',
    { method: 'POST', auth: true, body },
  )

export const getAdminRedemptions = (params: {
  page?: number
  limit?: number
  search?: string
  programId?: string | number
  status?: string
} = {}) =>
  request<AdminRedemptionsResponse>('/api/admin/rewards/redemptions.php', {
    auth: true,
    query: params,
  })

export const updateRedemptionStatus = (id: number, status: 'cancelled' | 'expired') =>
  request<{ success: boolean }>('/api/admin/rewards/redemptions.php', {
    method: 'PATCH',
    auth: true,
    body: { id, status },
  })

export const getGiftPool = (params: {
  page?: number
  limit?: number
  search?: string
  status?: string
  productId?: string
} = {}) =>
  request<GiftPoolResponse>('/api/admin/rewards/gift-pool.php', { auth: true, query: params })

export const generateGiftPoolCodes = (body: {
  productId: string
  quantity: number
  expiresAt: string
}) =>
  request<{
    success: boolean
    inserted: number
    product: string
    activeCoupons: number
    message: string
  }>('/api/admin_rewards.php', { method: 'POST', auth: true, body: { action: 'generate_coupons', ...body } })

export const getRewardsStats = (params: {
  dateFrom?: string
  dateTo?: string
  productId?: string
  programId?: string
  status?: string
} = {}) =>
  request<RewardsStatsResponse>('/api/admin/rewards/stats.php', { auth: true, query: params })
